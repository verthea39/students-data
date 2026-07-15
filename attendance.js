/**
 * Smart Attendance CRM - State Management and Logic
 */

// --- 1. STATE INITIALIZATION ---
let AppState = {
    members: JSON.parse(localStorage.getItem('smartCRM_members')) || [],
    logs: JSON.parse(localStorage.getItem('smartCRM_logs')) || []
};

// Current context date for Check-In
let contextDate = new Date().toISOString().split('T')[0];

const saveState = () => {
    localStorage.setItem('smartCRM_members', JSON.stringify(AppState.members));
    localStorage.setItem('smartCRM_logs', JSON.stringify(AppState.logs));
    updateAnalytics();
    renderLogs();
};

// --- 2. DOM ELEMENTS ---
// Tabs
const tabBtns = document.querySelectorAll('.tab-btn');
const views = document.querySelectorAll('.view');

// Date Context
const datePicker = document.getElementById('date-context');

// Forms & Inputs
const addMemberForm = document.getElementById('add-member-form');
const memberIdInput = document.getElementById('member-id');
const memberNameInput = document.getElementById('member-name');
const memberRoleInput = document.getElementById('member-role');

// Lists & Tables
const directoryList = document.getElementById('directory-list');
const rosterTbody = document.getElementById('roster-tbody');
const logsTbody = document.getElementById('logs-tbody');

// Analytics Counters
const statTotalLogs = document.getElementById('stat-total-logs');
const statOnsite = document.getElementById('stat-onsite');
const statRemote = document.getElementById('stat-remote');


// --- 3. EVENT LISTENERS ---

// Tab Switching
tabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
        // Update active classes on buttons
        tabBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        
        // Update active classes on views
        const targetId = btn.getAttribute('data-target');
        views.forEach(v => {
            if(v.id === targetId) {
                v.classList.add('active');
            } else {
                v.classList.remove('active');
            }
        });
    });
});

// Date Picker Change
datePicker.addEventListener('change', (e) => {
    contextDate = e.target.value;
    renderRoster(); // Re-render check-in table for the new date
});

// Add New Member
addMemberForm.addEventListener('submit', (e) => {
    e.preventDefault();
    
    const id = memberIdInput.value.trim();
    const name = memberNameInput.value.trim();
    const role = memberRoleInput.value.trim();
    
    // Simple validation for unique ID
    if(AppState.members.find(m => m.id === id)) {
        alert('Member ID already exists!');
        return;
    }
    
    AppState.members.push({ id, name, role });
    saveState();
    
    // Reset form
    addMemberForm.reset();
    
    // Re-render UI components
    renderDirectory();
    renderRoster();
});


// --- 4. RENDER FUNCTIONS ---

// Render CRM Directory Sidebar
const renderDirectory = () => {
    directoryList.innerHTML = '';
    AppState.members.forEach(member => {
        const li = document.createElement('li');
        li.className = 'directory-item';
        li.innerHTML = `
            <div class="dir-name">${member.name}</div>
            <div class="dir-meta"><span>${member.id}</span> <span>${member.role}</span></div>
        `;
        directoryList.appendChild(li);
    });
};

// Render Check-In Roster for current contextDate
const renderRoster = () => {
    rosterTbody.innerHTML = '';
    
    // Get all logs for the current context date to map existing statuses
    const logsForDate = AppState.logs.filter(log => log.dateContext === contextDate);
    
    AppState.members.forEach(member => {
        // Find if member already has a log for this date
        const existingLog = logsForDate.find(log => log.memberId === member.id);
        const currentStatus = existingLog ? existingLog.status : 'Not Marked';
        
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td><strong>${member.id}</strong></td>
            <td>${member.name}</td>
            <td>${member.role}</td>
            <td>
                <select class="status-select" data-member-id="${member.id}" data-val="${currentStatus}">
                    <option value="Not Marked" ${currentStatus === 'Not Marked' ? 'selected' : ''}>Not Marked</option>
                    <option value="Present" ${currentStatus === 'Present' ? 'selected' : ''}>Present (On-Site)</option>
                    <option value="Remote" ${currentStatus === 'Remote' ? 'selected' : ''}>Remote</option>
                    <option value="Late" ${currentStatus === 'Late' ? 'selected' : ''}>Late</option>
                    <option value="Absent" ${currentStatus === 'Absent' ? 'selected' : ''}>Absent</option>
                </select>
            </td>
        `;
        rosterTbody.appendChild(tr);
    });
    
    // Attach event listeners to new selects
    document.querySelectorAll('.status-select').forEach(select => {
        select.addEventListener('change', handleStatusChange);
    });
};

// Handle Attendance Status Change
const handleStatusChange = (e) => {
    const select = e.target;
    const newStatus = select.value;
    const memberId = select.getAttribute('data-member-id');
    const member = AppState.members.find(m => m.id === memberId);
    
    // Update color styling via data attribute
    select.setAttribute('data-val', newStatus.split(' ')[0]); // Handle "Present (On-Site)" -> "Present"
    
    const cleanStatus = newStatus.includes('Present') ? 'Present' : newStatus;

    // Check if log exists for this member on this date
    const logIndex = AppState.logs.findIndex(log => log.memberId === memberId && log.dateContext === contextDate);
    
    if (logIndex > -1) {
        if (cleanStatus === 'Not Marked') {
            // Remove log if changed back to Not Marked
            AppState.logs.splice(logIndex, 1);
        } else {
            // Update existing log
            AppState.logs[logIndex].status = cleanStatus;
            AppState.logs[logIndex].timestamp = new Date().toISOString();
        }
    } else {
        if (cleanStatus !== 'Not Marked') {
            // Create new log
            AppState.logs.push({
                id: 'LOG-' + Date.now(),
                timestamp: new Date().toISOString(),
                dateContext: contextDate,
                memberId: memberId,
                memberName: member.name,
                status: cleanStatus
            });
        }
    }
    
    // Save to LocalStorage instantly (< 200ms)
    saveState();
};

// Update Live Analytics
const updateAnalytics = () => {
    statTotalLogs.textContent = AppState.logs.length;
    
    const onsiteCount = AppState.logs.filter(log => log.status === 'Present').length;
    statOnsite.textContent = onsiteCount;
    
    const remoteCount = AppState.logs.filter(log => log.status === 'Remote').length;
    statRemote.textContent = remoteCount;
};

// Render Master Log Auditor Table
const renderLogs = () => {
    logsTbody.innerHTML = '';
    
    // Sort logs descending by timestamp
    const sortedLogs = [...AppState.logs].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    
    sortedLogs.forEach(log => {
        const tr = document.createElement('tr');
        
        // Format timestamp nicely
        const dateObj = new Date(log.timestamp);
        const timeString = dateObj.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit', second:'2-digit'});
        const dateString = dateObj.toLocaleDateString();
        
        tr.innerHTML = `
            <td><span style="color:var(--text-secondary); margin-right:8px">${dateString}</span> <strong>${timeString}</strong></td>
            <td>${log.dateContext}</td>
            <td>${log.memberId}</td>
            <td>${log.memberName}</td>
            <td><span class="status-select" data-val="${log.status}" style="display:inline-block; border:none; padding:4px 8px; background:rgba(0,0,0,0.2)">${log.status}</span></td>
        `;
        logsTbody.appendChild(tr);
    });
};


// --- 5. INITIALIZATION SEQUENCE ---
const init = () => {
    // Set Date Picker to today
    datePicker.value = contextDate;
    
    // Optional: Add dummy data if empty for demonstration purposes
    if (AppState.members.length === 0) {
        AppState.members = [
            { id: 'EMP-01', name: 'Alex Mercer', role: 'Design' },
            { id: 'EMP-02', name: 'Sarah Chen', role: 'Eng' },
            { id: 'EMP-03', name: 'David Miller', role: 'Mktg' }
        ];
        saveState(); // Will also trigger renderLogs & analytics
    }
    
    renderDirectory();
    renderRoster();
    updateAnalytics();
    renderLogs();
};

// Boot App
init();
