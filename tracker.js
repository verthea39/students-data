import { supabase, isSupabaseConfigured } from './supabaseClient.js';
import { quranSurahs, quranPages } from './quranData.js';

/**
 * QuranTrack - Application Logic
 */

// Block pinch-to-zoom on iOS Safari
document.addEventListener('gesturestart', function(e) {
    e.preventDefault();
});
document.addEventListener('dblclick', function(e) {
    // Only prevent default on non-input elements to preserve native behavior for forms
    if (e.target.tagName !== 'INPUT' && e.target.tagName !== 'TEXTAREA') {
        e.preventDefault();
    }
});

// --- 1. MOCK DATA STATE (Fallback) ---
// Global State
export const AppState = {
    user: JSON.parse(localStorage.getItem('quranTrack_user')) || null,
    students: JSON.parse(localStorage.getItem('quranTrack_students')) || [],
    logs: JSON.parse(localStorage.getItem('quranTrack_logs')) || []
};

export let currentAttendanceMode = 'daily';
export let currentLogMode = 'daily';

export function getISOWeekString(dateStr) {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + 3 - (d.getDay() + 6) % 7);
    const week1 = new Date(d.getFullYear(), 0, 4);
    const week = 1 + Math.round(((d.getTime() - week1.getTime()) / 86400000 - 3 + (week1.getDay() + 6) % 7) / 7);
    return `${d.getFullYear()}-W${week.toString().padStart(2, '0')}`;
}

const saveState = async () => {
    localStorage.setItem('quranTrack_user', JSON.stringify(AppState.user));
    
    if (isSupabaseConfigured()) {
        console.log("Using Supabase for data persistence.");
        // Data is pushed individually during actions when using Supabase
    } else {
        localStorage.setItem('quranTrack_students', JSON.stringify(AppState.students));
        localStorage.setItem('quranTrack_logs', JSON.stringify(AppState.logs));
    }
};

const loadData = async () => {
    if (isSupabaseConfigured()) {
        try {
            console.log("Fetching data from Supabase...");
            const { data: students, error: stuError } = await supabase.from('students').select('*');
            const { data: logs, error: logError } = await supabase.from('logs').select('*');
            
            if (stuError) throw stuError;
            if (logError) throw logError;

            // Always sync local state with cloud state, even if empty
            if (students) {
                AppState.students = students.map(s => ({
                    id: s.id,
                    name: s.name,
                    currentJuz: s.current_juz,
                    level: s.level,
                    score: s.score,
                    recentGrade: s.recent_grade,
                    attendanceRecord: s.attendance_record,
                    place: s.place,
                    whatsapp: s.whatsapp,
                    dob: s.dob,
                    father_name: s.father_name,
                    father_job: s.father_job,
                    mother_name: s.mother_name,
                    mother_job: s.mother_job,
                    aadhaar: s.aadhaar,
                    address: s.address,
                    email: s.email,
                    batch: s.batch || 'Hifz' // Default to Hifz for older records
                }));
            }
            
            if (logs) {
                AppState.logs = logs.map(l => ({
                    id: l.id,
                    studentId: l.student_id,
                    date: l.date,
                    attendance: l.attendance,
                    sabaq: l.sabaq,
                    rating: l.rating,
                    sabaqi: l.sabaqi,
                    manzil: l.manzil,
                    remarks: l.remarks
                }));
            }
        } catch (error) {
            console.error("Error fetching from Supabase (falling back to LocalStorage):", error);
        }
    }
    checkAuth();
};

// --- 2. AUTHENTICATION ---
const loginApp = document.getElementById('login-app');
const teacherApp = document.getElementById('teacher-app');
const studentApp = document.getElementById('student-app');

const checkAuth = () => {
    if (!AppState.user) {
        if (loginApp) loginApp.style.display = 'flex';
        if (teacherApp) teacherApp.style.display = 'none';
        if (studentApp) studentApp.style.display = 'none';
        return;
    }
    
    if (loginApp) loginApp.style.display = 'none';

    if (AppState.user.role === 'admin') {
        if (teacherApp) teacherApp.style.display = 'flex';
        if (studentApp) studentApp.style.display = 'none';
        const adminNameEl = document.getElementById('logged-admin-name');
        if (adminNameEl) adminNameEl.textContent = AppState.user.name;
        renderTeacherApp();
    } else {
        if (teacherApp) teacherApp.style.display = 'none';
        if (studentApp) studentApp.style.display = 'flex';
        const studentNameEl = document.getElementById('logged-student-name');
        if (studentNameEl) studentNameEl.textContent = AppState.user.name;
        const studentImgEl = document.getElementById('student-profile-img');
        if (studentImgEl) studentImgEl.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(AppState.user.name)}&background=047857&color=fff`;
        renderStudentApp();
    }
};

// Handle Login Submission
const loginForm = document.getElementById('login-form');
if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = document.getElementById('login-email').value;
        const password = document.getElementById('login-password').value;
        const errorEl = document.getElementById('login-error');
        const submitBtn = document.getElementById('login-submit-btn');
        
        errorEl.style.display = 'none';
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i><span> Signing in...</span>';

        try {
            // Always allow demo credentials to pass
            if (email === 'admin@example.com' && password === 'admin123') {
                AppState.user = { role: 'admin', name: 'Ustad. Shameer' };
            } else if (email === 'student@example.com' && password === 'student123') {
                const topStudent = AppState.students[0];
                AppState.user = { role: 'student', id: topStudent ? topStudent.id : 'STU-001', name: topStudent ? topStudent.name : 'Student' };
            } else if (isSupabaseConfigured()) {
                const { data, error } = await supabase.auth.signInWithPassword({
                    email: email,
                    password: password,
                });
                
                if (error) throw error;
                
                AppState.user = { role: 'admin', name: data.user.email.split('@')[0], id: data.user.id };
            } else {
                throw new Error("Invalid credentials. Please try again.");
            }
            
            saveState();
            checkAuth();
            
        } catch (error) {
            errorEl.textContent = error.message || "Invalid credentials. Please try again.";
            errorEl.style.display = 'block';
        } finally {
            submitBtn.disabled = false;
            submitBtn.innerHTML = '<span>Sign In</span><i class="fa-solid fa-arrow-right"></i>';
        }
    });
}

// Role Switcher / Logout Buttons
document.querySelectorAll('.switch-role-btn').forEach(btn => {
    btn.addEventListener('click', async (e) => {
        e.preventDefault();
        const newRole = e.currentTarget.dataset.role;
        
        if (newRole === 'logout') {
            AppState.user = null;
            if (isSupabaseConfigured()) {
                await supabase.auth.signOut();
            }
            saveState();
            checkAuth();
            return;
        }

        if (newRole === 'student') {
            const topStudent = AppState.students[0];
            AppState.user = { role: 'student', id: topStudent ? topStudent.id : 'STU-001', name: topStudent ? topStudent.name : 'Student' };
        } else {
            AppState.user = { role: 'admin', name: 'Ustad. Shameer' };
        }
        saveState();
        checkAuth();
    });
});

// --- 3. DOM HELPERS & NAVIGATION ---
const setupNav = (navId, titleId) => {
    const navItems = document.querySelectorAll(`#${navId} .nav-item[data-target]`);
    const pageTitle = document.getElementById(titleId);
    navItems.forEach(item => {
        item.addEventListener('click', (e) => {
            e.preventDefault();
            const targetId = item.getAttribute('data-target');
            navItems.forEach(nav => nav.classList.remove('active'));
            item.classList.add('active');
            pageTitle.textContent = item.textContent.trim();
            
            const container = item.closest('.dashboard-layout').querySelector('.views-container');
            const views = container.querySelectorAll('.view-section');
            views.forEach(view => {
                if(view.id === targetId) {
                    view.style.display = 'block';
                    view.classList.remove('active');
                    void view.offsetWidth;
                    view.classList.add('active');
                } else {
                    view.style.display = 'none';
                }
            });
            document.querySelector(`#sidebar-${navId.split('-')[1]}`).classList.remove('open');
            
            if(targetId === 'dashboard-view') renderAdminDashboard();
            if(targetId === 'students-view') renderAdminStudents();
            if(targetId === 'attendance-view') renderAttendanceView();
            if(targetId === 'leaderboard-view') renderAdminLeaderboard();
            if(targetId === 'log-view') renderDailyLogTable();
            if(targetId === 'student-my-progress') renderStudentProgress();
            if(targetId === 'student-leaderboard-view') renderStudentLeaderboard();
        });
    });
};

setupNav('sidebar-admin', 'page-title-admin');
setupNav('sidebar-student', 'page-title-student');

document.getElementById('menu-toggle-admin').addEventListener('click', () => document.getElementById('sidebar-admin').classList.add('open'));
document.getElementById('close-sidebar-admin').addEventListener('click', () => document.getElementById('sidebar-admin').classList.remove('open'));
document.getElementById('menu-toggle-student').addEventListener('click', () => document.getElementById('sidebar-student').classList.add('open'));
document.getElementById('close-sidebar-student').addEventListener('click', () => document.getElementById('sidebar-student').classList.remove('open'));

const todayStr = new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
document.querySelectorAll('.current-date').forEach(el => el.textContent = todayStr);

const getGradeBadge = (grade) => `<span class="badge ${grade}">${grade}</span>`;

// --- 4. TEACHER APP RENDERERS ---
const renderTeacherApp = () => {
    renderAdminDashboard();
    renderAdminStudents();
    renderAttendanceView();
};

const renderAdminDashboard = () => {
    document.getElementById('dash-total-students').textContent = AppState.students.length;
    const todayLog = AppState.logs.filter(l => new Date(l.date).toDateString() === new Date().toDateString());
    document.getElementById('dash-present').textContent = todayLog.length > 0 ? todayLog.filter(l => l.attendance === 'Present').length : 38; 
    document.getElementById('dash-logs').textContent = AppState.logs.length;
    
    const sorted = [...AppState.students].sort((a, b) => b.score - a.score);
    if(sorted.length > 0) document.getElementById('dash-top-student').textContent = sorted[0].name.split(' ')[0];

    const list = document.getElementById('recent-logs-list');
    list.innerHTML = '';
    const recent = [...AppState.logs].reverse().slice(0, 5);
    if(recent.length === 0) list.innerHTML = '<p class="p-3" style="color:var(--gray)">No logs yet.</p>';
    recent.forEach(log => {
        const student = AppState.students.find(s => s.id === log.studentId);
        list.innerHTML += `
            <div class="log-item">
                <div>
                    <strong>${student ? student.name : 'Unknown'}</strong>
                    <div style="font-size: 0.8rem; color: var(--gray)">${log.sabaq || 'No Sabaq'}</div>
                </div>
                <div>${getGradeBadge(log.rating)}</div>
            </div>`;
    });
};

const renderAdminStudents = () => {
    const tbody = document.getElementById('students-tbody');
    tbody.innerHTML = '';
    
    const filterSelect = document.getElementById('filter-students-batch');
    const selectedBatch = filterSelect ? filterSelect.value : 'All';
    let studentsToRender = selectedBatch === 'All' ? AppState.students : AppState.students.filter(s => s.batch === selectedBatch);
    studentsToRender = [...studentsToRender].sort((a, b) => a.id.localeCompare(b.id));
    
    studentsToRender.forEach(student => {
        tbody.innerHTML += `
            <tr>
                <td data-label="ID"><strong>${student.id}</strong></td>
                <td data-label="Name"><div style="display:flex; align-items:center; gap:10px;"><img src="https://ui-avatars.com/api/?name=${encodeURIComponent(student.name)}&background=random" style="width:30px; border-radius:50%"> ${student.name}</div></td>
                <td data-label="Current Juz">Juz ${student.currentJuz}</td>
                <td data-label="Actions">
                    <div style="display:flex; gap: 5px; justify-content: flex-end;">
                        <button class="btn btn-primary" style="padding: 6px 10px; font-size: 0.8rem;" onclick="window.viewStudentProfile('${student.id}')" title="View Profile"><i class="fa-solid fa-eye"></i></button>
                        <button class="btn btn-secondary-outline" style="padding: 6px 10px; font-size: 0.8rem;" onclick="window.editStudent('${student.id}')" title="Edit Student"><i class="fa-solid fa-pen"></i></button>
                        <button class="btn" style="background: rgba(220, 38, 38, 0.1); color: #dc2626; border: 1px solid rgba(220, 38, 38, 0.2); padding: 6px 10px; font-size: 0.8rem;" onclick="window.deleteStudent('${student.id}')" title="Delete Student"><i class="fa-solid fa-trash"></i></button>
                    </div>
                </td>
            </tr>`;
    });
};

const renderAttendanceView = () => {
    const tbody = document.getElementById('attendance-tbody');
    if(!tbody) return;
    tbody.innerHTML = '';
    
    const filterSelect = document.getElementById('filter-attendance-batch');
    const selectedBatch = filterSelect ? filterSelect.value : 'All';
    const filteredStudents = selectedBatch === 'All' ? AppState.students : AppState.students.filter(s => s.batch === selectedBatch);
    
    // Sort students by ID for easier attendance taking
    const sorted = [...filteredStudents].sort((a, b) => a.id.localeCompare(b.id));
    
    if (currentAttendanceMode !== 'daily') {
        const thead = document.getElementById('attendance-thead');
        if (thead) thead.innerHTML = `<tr><th>Student</th><th>Summary</th><th>Attendance %</th></tr>`;
        
        let logsForPeriod = [];
        if (currentAttendanceMode === 'monthly') {
            const dateVal = document.getElementById('attendance-month').value;
            const m = dateVal ? dateVal.substring(0, 7) : '';
            if (m) logsForPeriod = AppState.logs.filter(l => l.date && l.date.startsWith(m));
        } else {
            const dateVal = document.getElementById('attendance-week').value;
            const w = dateVal ? getISOWeekString(dateVal) : '';
            if (w) logsForPeriod = AppState.logs.filter(l => l.date && getISOWeekString(l.date) === w);
        }
        
        sorted.forEach(student => {
            const studentLogs = logsForPeriod.filter(l => l.studentId === student.id);
            const present = studentLogs.filter(l => l.attendance === 'Present').length;
            const absent = studentLogs.filter(l => l.attendance === 'Absent').length;
            const total = present + absent;
            const pct = total > 0 ? Math.round((present / total) * 100) : 0;
            
            // Generate visual dots for the period
            studentLogs.sort((a,b) => a.date.localeCompare(b.date));
            let dotsHtml = '<div style="display: flex; gap: 4px; flex-wrap: wrap; margin-top: 5px;">';
            studentLogs.forEach(log => {
                const dateStr = log.date.split('T')[0];
                let bgColor = log.attendance === 'Present' ? 'var(--primary)' : '#ef4444';
                let titleText = dateStr + ': ' + log.attendance;
                dotsHtml += `<div title="${titleText}" style="width: 12px; height: 12px; border-radius: 50%; background-color: ${bgColor}; flex-shrink: 0;"></div>`;
            });
            if (studentLogs.length === 0) {
                dotsHtml += '<span style="font-size: 0.8rem; color: var(--gray);">No data found</span>';
            }
            dotsHtml += '</div>';
            
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td><strong>${student.name}</strong><br><small class="text-muted">${student.id}</small></td>
                <td data-label="Summary">
                    <div style="font-size:0.9rem; margin-bottom: 4px; text-align: left;">Present: <strong>${present}</strong> &nbsp;|&nbsp; Absent: <strong>${absent}</strong></div>
                    <div style="display: flex; justify-content: flex-start;">${dotsHtml}</div>
                </td>
                <td data-label="Attendance %"><span class="badge ${pct >= 80 ? 'bg-emerald text-primary' : (pct > 50 ? 'bg-gold text-secondary' : 'bg-red text-danger')}">${pct}%</span></td>
            `;
            tbody.appendChild(tr);
        });
        return;
    }
    
    const thead = document.getElementById('attendance-thead');
    if (thead) thead.innerHTML = `<tr><th>Student</th><th>Attendance Status</th></tr>`;

    // Get current context date
    const dateInput = document.getElementById('attendance-date');
    if (!dateInput.value) {
        dateInput.value = new Date().toISOString().split('T')[0];
    }
    const contextDate = dateInput.value;
    
    // Filter existing logs for the selected date
    const logsForDate = AppState.logs.filter(l => l.date && l.date.startsWith(contextDate));
    
    // Move students with marked attendance to the bottom
    sorted.sort((a, b) => {
        const logA = logsForDate.find(l => l.studentId === a.id);
        const logB = logsForDate.find(l => l.studentId === b.id);
        const hasA = logA && (logA.attendance === 'Present' || logA.attendance === 'Absent');
        const hasB = logB && (logB.attendance === 'Present' || logB.attendance === 'Absent');
        
        if (hasA && !hasB) return 1;
        if (!hasA && hasB) return -1;
        return a.id.localeCompare(b.id);
    });
    
    sorted.forEach(student => {
        const existingLog = logsForDate.find(l => l.studentId === student.id);
        const currentStatus = existingLog ? existingLog.attendance : '';
        
        let pastWeekHtml = '<div style="display: flex; gap: 4px; margin-top: 6px;" title="Past 7 Days History (including today)">';
        for (let i = 6; i >= 0; i--) {
            // Use 12:00 UTC to safely avoid any daylight saving time shifts
            const d = new Date(contextDate + 'T12:00:00Z');
            d.setUTCDate(d.getUTCDate() - i);
            const dateStr = d.toISOString().split('T')[0];
            
            const pastLog = AppState.logs.find(l => l.studentId === student.id && l.date?.startsWith(dateStr));
            let bgColor = 'var(--gray-light)';
            let titleText = dateStr + ': No Data';
            if (pastLog) {
                if (pastLog.attendance === 'Present') {
                    bgColor = 'var(--primary)';
                    titleText = dateStr + ': Present';
                } else if (pastLog.attendance === 'Absent') {
                    bgColor = '#ef4444'; // Red for absent
                    titleText = dateStr + ': Absent';
                }
            }
            pastWeekHtml += `<div title="${titleText}" style="width: 12px; height: 12px; border-radius: 50%; background-color: ${bgColor}; flex-shrink: 0;"></div>`;
        }
        pastWeekHtml += '</div>';
        
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>
                <strong>${student.name}</strong><br>
                <small class="text-muted">${student.id}</small>
                ${pastWeekHtml}
            </td>
            <td data-label="Status">
                <div style="display: flex; gap: 15px; align-items: center; justify-content: flex-start; padding-top: 5px;">
                    <label style="display: flex; align-items: center; gap: 5px; cursor: pointer; color: var(--primary); font-weight: 500;">
                        <input type="radio" name="attendance-${student.id}" value="Present" class="attendance-status-radio" data-student-id="${student.id}" style="width: 18px; height: 18px; accent-color: var(--primary);" ${currentStatus === 'Present' ? 'checked data-was-checked="true"' : 'data-was-checked="false"'}>
                        Present
                    </label>
                    <label style="display: flex; align-items: center; gap: 5px; cursor: pointer; color: #ef4444; font-weight: 500;">
                        <input type="radio" name="attendance-${student.id}" value="Absent" class="attendance-status-radio" data-student-id="${student.id}" style="width: 18px; height: 18px; accent-color: #ef4444;" ${currentStatus === 'Absent' ? 'checked data-was-checked="true"' : 'data-was-checked="false"'}>
                        Absent
                    </label>
                </div>
            </td>
        `;
        
        const radios = tr.querySelectorAll('.attendance-status-radio');
        radios.forEach(radio => {
            radio.addEventListener('click', async function(e) {
                e.preventDefault(); // Stop native checking so we fully control it based on DB success
                try {
                    let val = this.value;
                    const wasChecked = this.getAttribute('data-was-checked') === 'true';
                    
                    if (wasChecked) {
                        val = ''; // Clear the attendance
                    }
                    
                    // Auto-save logic
                    let isoDate = new Date().toISOString();
                    isoDate = contextDate + isoDate.substring(10);
                    
                    const existingLogIdx = AppState.logs.findIndex(l => l.studentId === student.id && l.date?.startsWith(contextDate));
                    
                    if (existingLogIdx >= 0) {
                        AppState.logs[existingLogIdx].attendance = val;
                        if (isSupabaseConfigured()) {
                            try {
                                const { error } = await supabase.from('logs').update({ attendance: val }).eq('id', AppState.logs[existingLogIdx].id);
                                if (error) console.error("Supabase update error:", error);
                            } catch(e) { console.error("Supabase network error:", e); }
                        }
                    } else if (val !== '') {
                        const newId = `LOG-${Date.now()}-${Math.floor(Math.random()*10000)}`;
                        const newLog = {
                            id: newId,
                            studentId: student.id,
                            date: isoDate,
                            attendance: val,
                            sabaq: '',
                            rating: '-',
                            sabaqi: '',
                            manzil: '',
                            remarks: ''
                        };
                        AppState.logs.push(newLog);
                        if (isSupabaseConfigured()) {
                            try {
                                const { error } = await supabase.from('logs').insert([{
                                    id: newLog.id,
                                    student_id: newLog.studentId,
                                    date: newLog.date,
                                    attendance: newLog.attendance,
                                    sabaq: newLog.sabaq,
                                    rating: newLog.rating,
                                    sabaqi: newLog.sabaqi,
                                    manzil: newLog.manzil,
                                    remarks: newLog.remarks
                                }]);
                                if (error) console.error("Supabase insert error:", error);
                            } catch(e) { console.error("Supabase network error:", e); }
                        }
                    }
                    
                    await saveState();
                    renderAdminDashboard(); // update dashboard stats
                    renderAttendanceView(); // immediately update the history view
                } catch (error) {
                    console.error("Attendance update error:", error);
                    alert("Failed to update attendance: " + (error.message || error.details || JSON.stringify(error)));
                    renderAttendanceView(); // restore visual state
                }
            });
        });
        
        tbody.appendChild(tr);
    });
};

document.querySelectorAll('.attendance-view-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
        currentAttendanceMode = e.target.getAttribute('data-mode');
        document.querySelectorAll('.attendance-view-btn').forEach(b => {
            b.classList.remove('btn-primary');
            b.classList.add('btn-secondary-outline');
        });
        e.target.classList.add('btn-primary');
        e.target.classList.remove('btn-secondary-outline');
        
        document.getElementById('attendance-date').classList.toggle('d-none', currentAttendanceMode !== 'daily');
        document.getElementById('attendance-week').classList.toggle('d-none', currentAttendanceMode !== 'weekly');
        document.getElementById('attendance-month').classList.toggle('d-none', currentAttendanceMode !== 'monthly');
        
        document.getElementById('save-attendance-btn')?.classList.toggle('d-none', currentAttendanceMode !== 'daily');
        document.getElementById('attendance-export-container').classList.toggle('d-none', currentAttendanceMode === 'daily');
        document.getElementById('attendance-title-text').textContent = 
            currentAttendanceMode === 'daily' ? 'Bulk Daily Attendance' : 
            currentAttendanceMode === 'weekly' ? 'Weekly Attendance Summary' : 'Monthly Attendance Summary';
            
        renderAttendanceView();
    });
});

document.getElementById('attendance-date')?.addEventListener('change', renderAttendanceView);
document.getElementById('attendance-week')?.addEventListener('change', renderAttendanceView);
document.getElementById('attendance-month')?.addEventListener('change', renderAttendanceView);

document.getElementById('save-attendance-btn')?.addEventListener('click', async () => {
    const radios = document.querySelectorAll('.attendance-status-radio:checked');
    const dateInput = document.getElementById('attendance-date');
    const contextDate = dateInput.value || new Date().toISOString().split('T')[0];
    
    // Create an ISO date starting with the context date, retaining approx current time
    let isoDate = new Date().toISOString();
    isoDate = contextDate + isoDate.substring(10);
    
    const logsToInsert = [];
    const logsToUpdate = [];
    
    // Find existing logs for this date
    const existingLogsForDate = AppState.logs.filter(l => l.date && l.date.startsWith(contextDate));
    
    radios.forEach(radio => {
        const studentId = radio.dataset.studentId;
        const val = radio.value;
        
        const existingLog = existingLogsForDate.find(l => l.studentId === studentId);
        
        if (existingLog) {
            // Update existing log if changed
            if (existingLog.attendance !== val) {
                existingLog.attendance = val;
                logsToUpdate.push(existingLog);
            }
        } else {
            // Insert new log (whether Present or Absent)
            logsToInsert.push({
                id: `LOG-${Date.now()}-${Math.floor(Math.random()*10000)}`,
                student_id: studentId,
                date: isoDate,
                attendance: val,
                sabaq: '',
                rating: '',
                sabaqi: '',
                manzil: '',
                remarks: ''
            });
        }
    });

    if (isSupabaseConfigured()) {
        try {
            if (logsToInsert.length > 0) {
                const { error: insertErr } = await supabase.from('logs').insert(logsToInsert);
                if (insertErr) throw insertErr;
            }
            if (logsToUpdate.length > 0) {
                for (const log of logsToUpdate) {
                    const { error: updateErr } = await supabase.from('logs')
                        .update({ attendance: log.attendance })
                        .eq('id', log.id);
                    if (updateErr) throw updateErr;
                }
            }
        } catch(e) {
            console.error(e);
            alert("Failed to save to database: " + (e.message || e.details || JSON.stringify(e)));
            return;
        }
    }
    
    // Local state update
    const mappedInserts = logsToInsert.map(l => ({
        id: l.id,
        studentId: l.student_id,
        date: l.date,
        attendance: l.attendance,
        sabaq: l.sabaq,
        rating: l.rating,
        sabaqi: l.sabaqi,
        manzil: l.manzil,
        remarks: l.remarks
    }));
    
    AppState.logs = [...AppState.logs, ...mappedInserts];
    // logsToUpdate are already updated by reference in existingLog
    saveState();
    renderTeacherApp(); // re-render dashboard stats
    renderAttendanceView(); // immediately update the history view
    alert("Bulk attendance saved successfully!");
});

// Add Student Modal Logic
document.getElementById('add-student-btn')?.addEventListener('click', () => {
    document.getElementById('add-student-modal').classList.remove('d-none');
});

const closeStudentModal = () => {
    document.getElementById('add-student-modal').classList.add('d-none');
    document.getElementById('add-student-form').reset();
};

document.getElementById('close-student-modal')?.addEventListener('click', closeStudentModal);
document.getElementById('cancel-student-btn')?.addEventListener('click', closeStudentModal);

document.getElementById('add-student-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const submitBtn = e.target.querySelector('button[type="submit"]');
    submitBtn.textContent = 'Adding...';
    submitBtn.disabled = true;

    const name = document.getElementById('new-student-name').value.trim();
    const place = document.getElementById('new-student-place').value.trim();
    const whatsapp = document.getElementById('new-student-whatsapp').value.trim();
    const dob = document.getElementById('new-student-dob').value;
    const father_name = document.getElementById('new-student-father-name').value.trim();
    const father_job = document.getElementById('new-student-father-job').value.trim();
    const mother_name = document.getElementById('new-student-mother-name').value.trim();
    const mother_job = document.getElementById('new-student-mother-job').value.trim();
    const aadhaar = document.getElementById('new-student-aadhaar').value.trim();
    const email = document.getElementById('new-student-email').value.trim();
    const address = document.getElementById('new-student-address').value.trim();
    const batch = document.getElementById('new-student-batch').value;
    
    const juz = 1; // Default
    const level = 'Beginner Hifz'; // Default
    
    // Generate new ID (e.g., STU-041)
    let maxId = 0;
    AppState.students.forEach(s => {
        const num = parseInt(s.id.replace('STU-', ''));
        if (num > maxId) maxId = num;
    });
    const newId = `STU-${(maxId + 1).toString().padStart(3, '0')}`;
    
    const newStudent = {
        id: newId,
        name, place, whatsapp, dob, father_name, father_job, mother_name, mother_job, aadhaar, email, address, batch,
        currentJuz: juz,
        level: level,
        score: 0,
        recentGrade: '-',
        attendanceRecord: 100
    };
    
    // Save to Supabase
    if (isSupabaseConfigured()) {
        try {
            const { error } = await supabase.from('students').insert([{
                id: newStudent.id,
                name: newStudent.name,
                current_juz: newStudent.currentJuz,
                level: newStudent.level,
                score: newStudent.score,
                recent_grade: newStudent.recentGrade,
                attendance_record: newStudent.attendanceRecord,
                place: newStudent.place,
                whatsapp: newStudent.whatsapp,
                dob: newStudent.dob,
                father_name: newStudent.father_name,
                father_job: newStudent.father_job,
                mother_name: newStudent.mother_name,
                mother_job: newStudent.mother_job,
                aadhaar: newStudent.aadhaar,
                address: newStudent.address,
                email: newStudent.email,
                batch: newStudent.batch
            }]);
            if (error) throw error;
        } catch (error) {
            console.error("Error saving student to DB:", error);
            alert("Database Error: " + (error.message || error.details || JSON.stringify(error)) + "\n\nPlease ensure you ran the SQL command to add all new profile columns.");
            submitBtn.textContent = 'Add Student';
            submitBtn.disabled = false;
            return;
        }
    }
    
    AppState.students.push(newStudent);
    saveState();
    renderAdminStudents();
    
    closeStudentModal();
    submitBtn.textContent = 'Add Student';
    submitBtn.disabled = false;
});

window.viewStudentProfile = (id) => {
    const student = AppState.students.find(s => s.id === id);
    if (!student) return;

    // Set a data attribute on the edit button
    const editBtn = document.getElementById('profile-edit-btn');
    if (editBtn) editBtn.setAttribute('data-student-id', id);

    // Populate data
    document.getElementById('profile-detail-name').textContent = student.name || 'N/A';
    document.getElementById('profile-detail-place').textContent = student.place || 'N/A';
    document.getElementById('profile-detail-whatsapp').textContent = student.whatsapp || 'N/A';
    document.getElementById('profile-detail-dob').textContent = student.dob || 'N/A';
    document.getElementById('profile-detail-father-name').textContent = student.father_name || 'N/A';
    document.getElementById('profile-detail-father-job').textContent = student.father_job || 'N/A';
    document.getElementById('profile-detail-mother-name').textContent = student.mother_name || 'N/A';
    document.getElementById('profile-detail-mother-job').textContent = student.mother_job || 'N/A';
    document.getElementById('profile-detail-aadhaar').textContent = student.aadhaar || 'N/A';
    document.getElementById('profile-detail-address').textContent = student.address || 'N/A';
    document.getElementById('profile-detail-email').textContent = student.email || 'N/A';
    document.getElementById('profile-detail-avatar').src = `https://ui-avatars.com/api/?name=${encodeURIComponent(student.name)}&background=random`;
    
    // Switch view
    document.querySelectorAll('.view-section').forEach(el => { el.classList.add('d-none'); }); if(document.getElementById('student-leaderboard-view')) document.getElementById('student-leaderboard-view').classList.add('d-none');
    document.getElementById('student-profile-view').classList.remove('d-none');
};

document.getElementById('back-to-directory-btn')?.addEventListener('click', () => {
    document.querySelectorAll('.view-section').forEach(el => el.classList.add('d-none'));
    document.getElementById('students-view').classList.remove('d-none');
});

document.getElementById('profile-edit-btn')?.addEventListener('click', (e) => {
    const id = e.currentTarget.getAttribute('data-student-id');
    if (id) window.editStudent(id);
});

// Profile tab switching
document.querySelectorAll('.profile-tabs .tab-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
        document.querySelectorAll('.profile-tabs .tab-btn').forEach(b => {
            b.classList.remove('active');
            b.style.background = 'transparent';
            b.style.color = 'var(--text-secondary)';
        });
        e.target.classList.add('active');
        e.target.style.background = 'var(--bg-light)';
        e.target.style.color = 'var(--primary)';
    });
});

window.editStudent = (id) => {
    const student = AppState.students.find(s => s.id === id);
    if (!student) return;
    document.getElementById('edit-student-id').value = student.id;
    document.getElementById('edit-student-name').value = student.name || '';
    document.getElementById('edit-student-juz').value = student.currentJuz || 1;
    document.getElementById('edit-student-place').value = student.place || '';
    document.getElementById('edit-student-whatsapp').value = student.whatsapp || '';
    document.getElementById('edit-student-dob').value = student.dob || '';
    document.getElementById('edit-student-father-name').value = student.father_name || '';
    document.getElementById('edit-student-father-job').value = student.father_job || '';
    document.getElementById('edit-student-mother-name').value = student.mother_name || '';
    document.getElementById('edit-student-mother-job').value = student.mother_job || '';
    document.getElementById('edit-student-aadhaar').value = student.aadhaar || '';
    document.getElementById('edit-student-address').value = student.address || '';
    document.getElementById('edit-student-email').value = student.email || '';
    document.getElementById('edit-student-batch').value = student.batch || '1st Batch';
    document.getElementById('edit-student-modal').classList.remove('d-none');
};

const closeEditStudentModal = () => {
    document.getElementById('edit-student-modal').classList.add('d-none');
    document.getElementById('edit-student-form').reset();
};
document.getElementById('close-edit-student-modal').addEventListener('click', closeEditStudentModal);
document.getElementById('cancel-edit-student-btn').addEventListener('click', closeEditStudentModal);

document.getElementById('edit-student-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('edit-student-id').value;
    const name = document.getElementById('edit-student-name').value.trim();
    const juz = parseInt(document.getElementById('edit-student-juz').value);
    const place = document.getElementById('edit-student-place').value.trim();
    const whatsapp = document.getElementById('edit-student-whatsapp').value.trim();
    const dob = document.getElementById('edit-student-dob').value;
    const father_name = document.getElementById('edit-student-father-name').value.trim();
    const father_job = document.getElementById('edit-student-father-job').value.trim();
    const mother_name = document.getElementById('edit-student-mother-name').value.trim();
    const mother_job = document.getElementById('edit-student-mother-job').value.trim();
    const aadhaar = document.getElementById('edit-student-aadhaar').value.trim();
    const email = document.getElementById('edit-student-email').value.trim();
    const address = document.getElementById('edit-student-address').value.trim();
    const batch = document.getElementById('edit-student-batch').value;

    const submitBtn = e.target.querySelector('button[type="submit"]');
    submitBtn.textContent = 'Saving...';
    submitBtn.disabled = true;

    if (isSupabaseConfigured()) {
        try {
            const { error } = await supabase.from('students').update({
                name, current_juz: juz, place, whatsapp, dob, father_name, father_job, mother_name, mother_job, aadhaar, email, address, batch
            }).eq('id', id);
            if (error) throw error;
        } catch (error) {
            console.error("Error updating student:", error);
            alert("Database Error: " + (error.message || error.details || JSON.stringify(error)) + "\n\nPlease ensure you ran the SQL command to add all new profile columns.");
            submitBtn.textContent = 'Save Changes';
            submitBtn.disabled = false;
            return;
        }
    }

    const index = AppState.students.findIndex(s => s.id === id);
    if (index !== -1) {
        AppState.students[index] = { ...AppState.students[index], name, currentJuz: juz, place, whatsapp, dob, father_name, father_job, mother_name, mother_job, aadhaar, email, address, batch };
    }
    
    saveState();
    renderAdminStudents();
    
    closeEditStudentModal();
    submitBtn.textContent = 'Save Changes';
    submitBtn.disabled = false;
});

window.deleteStudent = async (id) => {
    if (!confirm(`Are you sure you want to delete student ${id}? This action cannot be undone.`)) return;

    if (isSupabaseConfigured()) {
        try {
            // Delete related logs first to avoid foreign key constraints
            const { error: logError } = await supabase.from('logs').delete().eq('student_id', id);
            if (logError) throw logError;
            
            // Now delete the student
            const { error } = await supabase.from('students').delete().eq('id', id);
            if (error) throw error;
        } catch (error) {
            console.error("Error deleting student:", error);
            alert("Error deleting student from database.");
            return;
        }
    }

    AppState.students = AppState.students.filter(s => s.id !== id);
    AppState.logs = AppState.logs.filter(l => l.studentId !== id);
    
    saveState();
    renderAdminStudents();
};

let currentVerseTarget = null;
let currentVerseStudent = null;

const getPageForVerse = (surah, ayah) => {
    let low = 1;
    let high = 604;
    let result = 1;
    while (low <= high) {
        let mid = Math.floor((low + high) / 2);
        let p = quranPages[mid];
        if (p[0] < surah || (p[0] === surah && p[1] <= ayah)) {
            result = mid;
            low = mid + 1;
        } else {
            high = mid - 1;
        }
    }
    return result;
};

const extractPagesFromText = (text) => {
    if (!text) return '';
    const match = text.match(/\(?(\d+(?:\.\d+)?)\s*Pages?\)?/i);
    if (match) return match[1];
    if (/^\d+(?:\.\d+)?$/.test(text.trim())) return text.trim();
    return '';
};

const updatePagesInText = (text, pages) => {
    text = text.trim();
    const pagesStr = pages ? `(${pages} Pages)` : '';
    const regex = /\s*\(\d+(?:\.\d+)?\s*Pages?\)/i;
    const hasParenthesisPages = regex.test(text);
    
    if (hasParenthesisPages) {
        if (pages) {
            return text.replace(regex, ` ${pagesStr}`);
        } else {
            return text.replace(regex, '').trim();
        }
    }
    
    const plainRegex = /^\d+(?:\.\d+)?(?:\s*Pages?)?$/i;
    if (plainRegex.test(text) || text === '') {
        return pages ? `(${pages} Pages)` : '';
    }
    
    return pages ? `${text} ${pagesStr}` : text;
};

const updatePageCalculation = () => {
    const sSurah = parseInt(document.getElementById('verse-start-surah').value);
    const sAyah = parseInt(document.getElementById('verse-start-ayah').value);
    const eSurah = parseInt(document.getElementById('verse-end-surah').value);
    const eAyah = parseInt(document.getElementById('verse-end-ayah').value);
    
    if (!sSurah || !sAyah || !eSurah || !eAyah) return;
    
    const startPage = getPageForVerse(sSurah, sAyah);
    let endPage = getPageForVerse(eSurah, eAyah);
    
    let pages = 0;
    if (startPage === endPage) {
        pages = (eAyah - sAyah + 1) / 15;
    } else {
        pages = (endPage - startPage) + ((eAyah) / 15);
    }
    
    document.getElementById('verse-page-calc').textContent = Math.max(0.1, pages).toFixed(1) + ' Pages';
};

const setAyahBounds = (surahSelectId, ayahInputId) => {
    const surahId = parseInt(document.getElementById(surahSelectId).value);
    const surah = quranSurahs.find(s => s.id === surahId);
    const ayahInput = document.getElementById(ayahInputId);
    if (surah) {
        ayahInput.max = surah.verses;
        if (parseInt(ayahInput.value) > surah.verses) {
            ayahInput.value = surah.verses;
        }
        if (parseInt(ayahInput.value) < 1 || !ayahInput.value) {
            ayahInput.value = 1;
        }
    }
};

window.openVerseModal = (studentId, targetClass, tr) => {
    currentVerseStudent = studentId;
    currentVerseTarget = tr.querySelector(targetClass);
    
    const sSurah = document.getElementById('verse-start-surah');
    const eSurah = document.getElementById('verse-end-surah');
    
    if (sSurah.options.length === 0) {
        quranSurahs.forEach(s => {
            const opt = `<option value="${s.id}">${s.id}. ${s.name}</option>`;
            sSurah.innerHTML += opt;
            eSurah.innerHTML += opt;
        });
    }
    
    setAyahBounds('verse-start-surah', 'verse-start-ayah');
    setAyahBounds('verse-end-surah', 'verse-end-ayah');
    
    sSurah.addEventListener('change', () => { setAyahBounds('verse-start-surah', 'verse-start-ayah'); updatePageCalculation(); });
    eSurah.addEventListener('change', () => { setAyahBounds('verse-end-surah', 'verse-end-ayah'); updatePageCalculation(); });
    
    document.getElementById('verse-start-ayah').addEventListener('input', () => {
        setAyahBounds('verse-start-surah', 'verse-start-ayah');
        updatePageCalculation();
    });
    document.getElementById('verse-end-ayah').addEventListener('input', () => {
        setAyahBounds('verse-end-surah', 'verse-end-ayah');
        updatePageCalculation();
    });
    
    updatePageCalculation();
    document.getElementById('verse-logging-modal').classList.remove('d-none');
};

document.getElementById('close-verse-modal')?.addEventListener('click', () => {
    document.getElementById('verse-logging-modal').classList.add('d-none');
});
document.getElementById('cancel-verse-btn')?.addEventListener('click', () => {
    document.getElementById('verse-logging-modal').classList.add('d-none');
});

document.getElementById('save-verse-btn')?.addEventListener('click', () => {
    const sSurah = document.getElementById('verse-start-surah');
    const sAyah = document.getElementById('verse-start-ayah');
    const eSurah = document.getElementById('verse-end-surah');
    const eAyah = document.getElementById('verse-end-ayah');
    
    const pages = document.getElementById('verse-page-calc').textContent;
    
    const sName = quranSurahs.find(s => s.id === parseInt(sSurah.value)).name;
    const eName = quranSurahs.find(s => s.id === parseInt(eSurah.value)).name;
    
    let text = '';
    if (sSurah.value === eSurah.value) {
        text = `${sName} ${sAyah.value}-${eAyah.value} (${pages})`;
    } else {
        text = `${sName} ${sAyah.value} to ${eName} ${eAyah.value} (${pages})`;
    }
    
    if (currentVerseTarget) {
        currentVerseTarget.value = text;
        currentVerseTarget.dispatchEvent(new Event('change', { bubbles: true }));
    }
    document.getElementById('verse-logging-modal').classList.add('d-none');
});

window.renderDailyLogTable = () => {
    const tbody = document.getElementById('daily-log-tbody');
    if (!tbody) return;
    tbody.innerHTML = '';
    
    if (currentLogMode !== 'daily') {
        const thead = document.getElementById('log-thead');
        if (thead) thead.innerHTML = `<tr><th>Student</th><th class="text-left">Sabaq History</th><th class="text-left">Sabaqi History</th><th class="text-left">Manzil History</th></tr>`;
        
        let logsForPeriod = [];
        if (currentLogMode === 'monthly') {
            const dateVal = document.getElementById('daily-log-month').value;
            const m = dateVal ? dateVal.substring(0, 7) : '';
            if (m) logsForPeriod = AppState.logs.filter(l => l.date && l.date.startsWith(m));
        } else {
            const dateVal = document.getElementById('daily-log-week').value;
            const w = dateVal ? getISOWeekString(dateVal) : '';
            if (w) logsForPeriod = AppState.logs.filter(l => l.date && getISOWeekString(l.date) === w);
        }
        
        const filteredStudents = AppState.students.filter(s => s.batch === 'Hifz');
        
        filteredStudents.forEach(student => {
            const studentLogs = logsForPeriod.filter(l => l.studentId === student.id).sort((a,b) => a.date.localeCompare(b.date));
            
            let sabaqHtml = '';
            let sabaqiHtml = '';
            let manzilHtml = '';
            
            studentLogs.forEach(log => {
                const dateStr = log.date.substring(5, 10);
                if (log.sabaq && log.sabaq !== 'Done') {
                    sabaqHtml += `<div style="margin-bottom:4px; padding-bottom:4px; border-bottom:1px solid rgba(255,255,255,0.1);"><span style="font-size:10px; color:#aaa; margin-right:5px;">${dateStr}</span> ${log.sabaq}</div>`;
                }
                if (log.sabaqi && log.sabaqi !== 'Done') {
                    sabaqiHtml += `<div style="margin-bottom:4px; padding-bottom:4px; border-bottom:1px solid rgba(255,255,255,0.1);"><span style="font-size:10px; color:#aaa; margin-right:5px;">${dateStr}</span> ${log.sabaqi}</div>`;
                }
                if (log.manzil && log.manzil !== 'Done') {
                    manzilHtml += `<div style="margin-bottom:4px; padding-bottom:4px; border-bottom:1px solid rgba(255,255,255,0.1);"><span style="font-size:10px; color:#aaa; margin-right:5px;">${dateStr}</span> ${log.manzil}</div>`;
                }
            });
            
            tbody.innerHTML += `
                <tr data-student-id="${student.id}">
                    <td>
                        <div style="display:flex; align-items:center; gap:10px;">
                            <img src="https://ui-avatars.com/api/?name=${encodeURIComponent(student.name)}&background=random" style="width:30px; border-radius:50%">
                            <strong>${student.name}</strong>
                        </div>
                    </td>
                    <td class="text-left" data-label="Sabaq History" style="vertical-align: top;">${sabaqHtml || '-'}</td>
                    <td class="text-left" data-label="Sabaqi History" style="vertical-align: top;">${sabaqiHtml || '-'}</td>
                    <td class="text-left" data-label="Clear History" style="vertical-align: top;">${manzilHtml || '-'}</td>
                </tr>
            `;
        });
        return;
    }
    
    const thead = document.getElementById('log-thead');
    if (thead) thead.innerHTML = `<tr><th>Student</th><th class="text-center">Sabaq</th><th class="text-center">Sabaqi</th><th class="text-center">Clear</th></tr>`;

    const dateInput = document.getElementById('daily-log-date');
    if (dateInput && !dateInput.value) {
        dateInput.value = new Date().toISOString().split('T')[0];
    }
    const targetDateStr = dateInput ? dateInput.value : new Date().toISOString().split('T')[0];
    
    const filteredStudents = AppState.students.filter(s => s.batch === 'Hifz').sort((a, b) => a.id.localeCompare(b.id));
    
    filteredStudents.forEach(student => {
        const existingLog = AppState.logs.find(l => l.studentId === student.id && l.date?.startsWith(targetDateStr));
        
        const pastLogs = AppState.logs.filter(l => l.studentId === student.id && l.date < targetDateStr).sort((a, b) => b.date.localeCompare(a.date));
        const prevSabaq = pastLogs.length > 0 && pastLogs[0].sabaq && pastLogs[0].sabaq !== 'Done' ? pastLogs[0].sabaq.replace(/"/g, '&quot;') : '';
        
        const isSabaq = existingLog && existingLog.sabaq ? 'checked' : '';
        const sabaqText = (existingLog && existingLog.sabaq && existingLog.sabaq !== 'Done') ? existingLog.sabaq.replace(/"/g, '&quot;') : '';
        
        const isSabaqi = existingLog && existingLog.sabaqi ? 'checked' : '';
        const sabaqiText = (existingLog && existingLog.sabaqi && existingLog.sabaqi !== 'Done') 
            ? existingLog.sabaqi.replace(/"/g, '&quot;') 
            : (existingLog && existingLog.sabaqi ? '' : prevSabaq);
        
        const isManzil = existingLog && existingLog.manzil ? 'checked' : '';
        const manzilText = (existingLog && existingLog.manzil && existingLog.manzil !== 'Done') ? existingLog.manzil.replace(/"/g, '&quot;') : '';
        
        tbody.innerHTML += `
            <tr data-student-id="${student.id}">
                <td>
                    <div style="display:flex; align-items:center; gap:10px;">
                        <img src="https://ui-avatars.com/api/?name=${encodeURIComponent(student.name)}&background=random" style="width:30px; border-radius:50%">
                        <strong>${student.name}</strong>
                    </div>
                </td>
                <td class="text-center" data-label="Sabaq">
                    <div class="log-cell-container">
                        <input type="checkbox" class="sabaq-check check-lg" ${isSabaq}>
                        <div class="d-flex align-center gap-5 mt-1">
                            <input type="text" class="sabaq-text form-control" style="font-size:0.8rem; padding:4px; text-align:center; flex: 2;" placeholder="Part read..." value="${sabaqText}">
                            <input type="number" step="0.1" min="0" class="sabaq-pages form-control" style="font-size:0.8rem; padding:4px; text-align:center; width:65px;" placeholder="Pages" value="${extractPagesFromText(sabaqText)}">
                            <button type="button" class="btn btn-sm btn-secondary-outline open-verse-modal" data-target=".sabaq-text" title="Log Verses" style="padding: 4px 8px;"><i class="fa-solid fa-book-open"></i></button>
                        </div>
                    </div>
                </td>
                <td class="text-center" data-label="Sabaqi">
                    <div class="log-cell-container">
                        <input type="checkbox" class="sabaqi-check check-lg" ${isSabaqi}>
                        <div class="d-flex align-center gap-5 mt-1">
                            <input type="text" class="sabaqi-text form-control" style="font-size:0.8rem; padding:4px; text-align:center; flex: 2;" placeholder="Part read..." value="${sabaqiText}">
                            <input type="number" step="0.1" min="0" class="sabaqi-pages form-control" style="font-size:0.8rem; padding:4px; text-align:center; width:65px;" placeholder="Pages" value="${extractPagesFromText(sabaqiText)}">
                            <button type="button" class="btn btn-sm btn-secondary-outline open-verse-modal" data-target=".sabaqi-text" title="Log Verses" style="padding: 4px 8px;"><i class="fa-solid fa-book-open"></i></button>
                        </div>
                    </div>
                </td>
                <td class="text-center" data-label="Clear">
                    <div class="log-cell-container">
                        <input type="checkbox" class="manzil-check check-lg" ${isManzil}>
                        <div class="d-flex align-center gap-5 mt-1">
                            <input type="text" class="manzil-text form-control" style="font-size:0.8rem; padding:4px; text-align:center; flex: 2;" placeholder="Part read..." value="${manzilText}">
                            <input type="number" step="0.1" min="0" class="manzil-pages form-control" style="font-size:0.8rem; padding:4px; text-align:center; width:65px;" placeholder="Pages" value="${extractPagesFromText(manzilText)}">
                            <button type="button" class="btn btn-sm btn-secondary-outline open-verse-modal" data-target=".manzil-text" title="Log Verses" style="padding: 4px 8px;"><i class="fa-solid fa-book-open"></i></button>
                        </div>
                    </div>
                </td>
            </tr>
        `;
    });
    
    // Bind modal buttons
    document.querySelectorAll('.open-verse-modal').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const tr = e.target.closest('tr');
            const targetClass = e.target.closest('.open-verse-modal').getAttribute('data-target');
            const studentId = tr.getAttribute('data-student-id');
            openVerseModal(studentId, targetClass, tr);
        });
    });
    
    // Auto-save bindings
    document.querySelectorAll('.sabaq-check, .sabaqi-check, .manzil-check').forEach(chk => {
        chk.addEventListener('change', () => {
            if (typeof window.updateDailyLogStats === 'function') window.updateDailyLogStats();
            if (typeof window.saveAllDailyLogs === 'function') window.saveAllDailyLogs(false);
        });
    });
    
    // Handle text change (sync text -> pages input)
    document.querySelectorAll('.sabaq-text, .sabaqi-text, .manzil-text').forEach(inp => {
        inp.addEventListener('change', () => {
            const tr = inp.closest('tr');
            const pages = extractPagesFromText(inp.value);
            if (inp.classList.contains('sabaq-text')) {
                tr.querySelector('.sabaq-pages').value = pages;
                if (inp.value.trim() !== '') tr.querySelector('.sabaq-check').checked = true;
            } else if (inp.classList.contains('sabaqi-text')) {
                tr.querySelector('.sabaqi-pages').value = pages;
                if (inp.value.trim() !== '') tr.querySelector('.sabaqi-check').checked = true;
            } else if (inp.classList.contains('manzil-text')) {
                tr.querySelector('.manzil-pages').value = pages;
                if (inp.value.trim() !== '') tr.querySelector('.manzil-check').checked = true;
            }
            if (typeof window.updateDailyLogStats === 'function') window.updateDailyLogStats();
            if (typeof window.saveAllDailyLogs === 'function') window.saveAllDailyLogs(false);
        });
    });

    // Handle pages change (sync pages -> text input)
    document.querySelectorAll('.sabaq-pages, .sabaqi-pages, .manzil-pages').forEach(inp => {
        inp.addEventListener('change', () => {
            const tr = inp.closest('tr');
            const pagesVal = inp.value.trim();
            if (inp.classList.contains('sabaq-pages')) {
                const txtInput = tr.querySelector('.sabaq-text');
                txtInput.value = updatePagesInText(txtInput.value, pagesVal);
                tr.querySelector('.sabaq-check').checked = true;
            } else if (inp.classList.contains('sabaqi-pages')) {
                const txtInput = tr.querySelector('.sabaqi-text');
                txtInput.value = updatePagesInText(txtInput.value, pagesVal);
                tr.querySelector('.sabaqi-check').checked = true;
            } else if (inp.classList.contains('manzil-pages')) {
                const txtInput = tr.querySelector('.manzil-text');
                txtInput.value = updatePagesInText(txtInput.value, pagesVal);
                tr.querySelector('.manzil-check').checked = true;
            }
            if (typeof window.updateDailyLogStats === 'function') window.updateDailyLogStats();
            if (typeof window.saveAllDailyLogs === 'function') window.saveAllDailyLogs(false);
        });
    });
    
    if (typeof window.updateDailyLogStats === 'function') window.updateDailyLogStats();
};

window.updateDailyLogStats = () => {
    const tbody = document.getElementById('daily-log-tbody');
    const container = document.getElementById('daily-log-stats-container');
    if (!tbody || !container) return;
    
    // Only show stats in daily mode
    if (currentLogMode !== 'daily') {
        container.classList.add('d-none');
        return;
    }
    
    container.classList.remove('d-none');
    
    const rows = tbody.querySelectorAll('tr');
    const total = rows.length;
    let sabaqCount = 0;
    let sabaqiCount = 0;
    let manzilCount = 0;
    
    rows.forEach(row => {
        if (row.querySelector('.sabaq-check')?.checked) sabaqCount++;
        if (row.querySelector('.sabaqi-check')?.checked) sabaqiCount++;
        if (row.querySelector('.manzil-check')?.checked) manzilCount++;
    });
    
    const sEl = document.getElementById('stat-sabaq-count');
    const sqEl = document.getElementById('stat-sabaqi-count');
    const mEl = document.getElementById('stat-manzil-count');
    
    if (sEl) sEl.textContent = `${sabaqCount}/${total}`;
    if (sqEl) sqEl.textContent = `${sabaqiCount}/${total}`;
    if (mEl) mEl.textContent = `${manzilCount}/${total}`;
};

document.querySelectorAll('.log-view-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
        currentLogMode = e.target.getAttribute('data-mode');
        document.querySelectorAll('.log-view-btn').forEach(b => {
            b.classList.remove('btn-primary');
            b.classList.add('btn-secondary-outline');
        });
        e.target.classList.add('btn-primary');
        e.target.classList.remove('btn-secondary-outline');
        
        document.getElementById('daily-log-date').classList.toggle('d-none', currentLogMode !== 'daily');
        document.getElementById('daily-log-week').classList.toggle('d-none', currentLogMode !== 'weekly');
        document.getElementById('daily-log-month').classList.toggle('d-none', currentLogMode !== 'monthly');
        
        document.getElementById('save-all-logs-btn')?.classList.toggle('d-none', currentLogMode !== 'daily');
        document.getElementById('log-export-container').classList.toggle('d-none', currentLogMode === 'daily');
        document.getElementById('log-title-text').textContent = 
            currentLogMode === 'daily' ? 'Daily Learning Log' : 
            currentLogMode === 'weekly' ? 'Weekly Log Summary' : 'Monthly Log Summary';
            
        renderDailyLogTable();
    });
});

document.getElementById('daily-log-date')?.addEventListener('change', renderDailyLogTable);
document.getElementById('daily-log-week')?.addEventListener('change', renderDailyLogTable);
document.getElementById('daily-log-month')?.addEventListener('change', renderDailyLogTable);

document.getElementById('filter-students-batch')?.addEventListener('change', renderAdminStudents);
document.getElementById('filter-attendance-batch')?.addEventListener('change', renderAttendanceView);

window.saveAllDailyLogs = async (showUI = false) => {
    const btn = document.getElementById('save-all-logs-btn');
    if (showUI && btn) {
        btn.textContent = 'Saving...';
        btn.disabled = true;
    }
    
    const dateInput = document.getElementById('daily-log-date');
    const targetDateStr = (dateInput && dateInput.value) ? dateInput.value : new Date().toISOString().split('T')[0];
    
    // We append noon time so ISO string parsing doesn't shift the day backwards on some timezones
    const targetIsoDate = new Date(targetDateStr + 'T12:00:00Z').toISOString();

    const tbody = document.getElementById('daily-log-tbody');
    const rows = tbody.querySelectorAll('tr');
    
    let logsToUpsert = [];
    
    for (const row of rows) {
        const studentId = row.getAttribute('data-student-id');
        const sabaqChecked = row.querySelector('.sabaq-check').checked;
        const sabaqText = row.querySelector('.sabaq-text').value.trim();
        const sabaqiChecked = row.querySelector('.sabaqi-check').checked;
        const sabaqiText = row.querySelector('.sabaqi-text').value.trim();
        const manzilChecked = row.querySelector('.manzil-check').checked;
        const manzilText = row.querySelector('.manzil-text').value.trim();
        
        const existingLogIndex = AppState.logs.findIndex(l => l.studentId === studentId && l.date?.startsWith(targetDateStr));
        
        const resolveLogValue = (checked, text) => checked ? (text ? text : 'Done') : '';
        
        let currentLog = {};
        if (existingLogIndex >= 0) {
            currentLog = AppState.logs[existingLogIndex];
            currentLog.sabaq = resolveLogValue(sabaqChecked, sabaqText);
            currentLog.sabaqi = resolveLogValue(sabaqiChecked, sabaqiText);
            currentLog.manzil = resolveLogValue(manzilChecked, manzilText);
        } else {
            currentLog = {
                id: 'LOG-' + Date.now() + '-' + studentId,
                studentId: studentId,
                date: targetIsoDate,
                attendance: 'Present',
                sabaq: resolveLogValue(sabaqChecked, sabaqText),
                rating: '-',
                sabaqi: resolveLogValue(sabaqiChecked, sabaqiText),
                manzil: resolveLogValue(manzilChecked, manzilText),
                remarks: ''
            };
            AppState.logs.push(currentLog);
        }
        
        if (sabaqChecked || sabaqiChecked || manzilChecked) {
             const s = AppState.students.find(x => x.id === studentId);
             if (s) {
                 s.recentGrade = '-';
             }
        }
        
        logsToUpsert.push({
            id: currentLog.id,
            student_id: currentLog.studentId,
            date: currentLog.date,
            attendance: currentLog.attendance,
            sabaq: currentLog.sabaq,
            rating: currentLog.rating,
            sabaqi: currentLog.sabaqi,
            manzil: currentLog.manzil,
            remarks: currentLog.remarks
        });
    }
    
    if (isSupabaseConfigured()) {
        try {
            await supabase.from('logs').upsert(logsToUpsert);
            console.log("Successfully bulk synced logs with Supabase");
            
            for (const s of AppState.students) {
               await supabase.from('students').update({ score: s.score, recent_grade: s.recentGrade }).eq('id', s.id);
            }
        } catch (error) {
            console.error("Failed to sync with Supabase:", error);
            alert("Database Error! Logs saved locally only.");
        }
    }
    
    saveState();
    if (showUI) {
        alert('All Logs Saved!');
        if (btn) {
            btn.textContent = 'Save All Logs';
            btn.disabled = false;
        }
    }
};

document.getElementById('save-all-logs-btn')?.addEventListener('click', () => window.saveAllDailyLogs(true));

let logDebounceTimer;
document.getElementById('daily-log-tbody')?.addEventListener('input', (e) => {
    if (e.target.type === 'text' || e.target.type === 'number') {
        clearTimeout(logDebounceTimer);
        logDebounceTimer = setTimeout(() => {
            window.saveAllDailyLogs(false);
        }, 1000);
    }
});

document.getElementById('daily-log-tbody')?.addEventListener('change', (e) => {
    if (e.target.type === 'checkbox') {
        window.saveAllDailyLogs(false);
    }
});

const renderAdminLeaderboard = () => {
    const sorted = [...AppState.students].sort((a, b) => b.score - a.score);
    const top3 = sorted.slice(0, 3);
    const podium = document.getElementById('leaderboard-podium');
    podium.innerHTML = '';
    if(top3.length >= 3) {
        const step = (s, r) => `<div class="podium-step rank-${r}"><img src="https://ui-avatars.com/api/?name=${encodeURIComponent(s.name)}&background=random" class="podium-avatar"><div class="podium-name" style="font-size:0.8rem">${s.name.split(' ')[0]}</div><div class="podium-block">${r}</div></div>`;
        podium.innerHTML = step(top3[1], 2) + step(top3[0], 1) + step(top3[2], 3);
    }
    const tbody = document.getElementById('leaderboard-tbody');
    tbody.innerHTML = '';
    sorted.slice(3, 10).forEach((s, i) => {
        tbody.innerHTML += `<tr><td><strong>#${i + 4}</strong></td><td><div style="display:flex; align-items:center; gap:10px;"><img src="https://ui-avatars.com/api/?name=${encodeURIComponent(s.name)}&background=random" style="width:24px; border-radius:50%">${s.name}</div></td><td>${s.score} pts</td><td>${getGradeBadge(s.recentGrade)}</td></tr>`;
    });
};

// --- 5. STUDENT APP RENDERERS ---
const renderStudentApp = () => {
    renderStudentProgress();
};

const renderStudentProgress = () => {
    const s = AppState.students.find(x => x.id === AppState.user.id);
    if(!s) return;
    
    document.getElementById('stu-dash-name').textContent = s.name;
    document.getElementById('stu-dash-score').textContent = s.score + ' pts';
    document.getElementById('stu-dash-juz').textContent = s.currentJuz;
    document.getElementById('stu-dash-grade').innerHTML = getGradeBadge(s.recentGrade);
    document.getElementById('stu-dash-attendance').textContent = s.attendanceRecord + '%';

    const myLogs = AppState.logs.filter(l => l.studentId === s.id).reverse().slice(0, 5);
    const list = document.getElementById('stu-recent-logs-list');
    list.innerHTML = '';
    if(myLogs.length === 0) {
        list.innerHTML = '<p class="p-3" style="color:var(--gray)">No logs found.</p>';
    } else {
        myLogs.forEach(log => {
            const dateStr = new Date(log.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
            list.innerHTML += `
                <div class="log-item">
                    <div>
                        <strong>${dateStr}</strong>
                        <div style="font-size: 0.8rem; color: var(--gray)">Sabaq: ${log.sabaq || 'N/A'}</div>
                    </div>
                    <div>${getGradeBadge(log.rating)}</div>
                </div>`;
        });
    }
};

const renderStudentLeaderboard = () => {
    const sorted = [...AppState.students].sort((a, b) => b.score - a.score);
    const top3 = sorted.slice(0, 3);
    const podium = document.getElementById('stu-leaderboard-podium');
    podium.innerHTML = '';
    if(top3.length >= 3) {
        const step = (s, r) => `<div class="podium-step rank-${r}"><img src="https://ui-avatars.com/api/?name=${encodeURIComponent(s.name)}&background=random" class="podium-avatar"><div class="podium-name" style="font-size:0.8rem">${s.name.split(' ')[0]}</div><div class="podium-block">${r}</div></div>`;
        podium.innerHTML = step(top3[1], 2) + step(top3[0], 1) + step(top3[2], 3);
    }
    const tbody = document.getElementById('stu-leaderboard-tbody');
    tbody.innerHTML = '';
    
    let myRank = sorted.findIndex(x => x.id === AppState.user.id);
    
    sorted.slice(3, 10).forEach((s, i) => {
        const isMe = s.id === AppState.user.id;
        tbody.innerHTML += `<tr style="${isMe ? 'background: #d1fae5;' : ''}"><td><strong>#${i + 4}</strong></td><td><div style="display:flex; align-items:center; gap:10px;"><img src="https://ui-avatars.com/api/?name=${encodeURIComponent(s.name)}&background=random" style="width:24px; border-radius:50%">${s.name} ${isMe ? '(You)' : ''}</div></td><td>${s.score} pts</td></tr>`;
    });

    if(myRank >= 10) {
        const s = sorted[myRank];
        tbody.innerHTML += `<tr><td colspan="3" style="text-align:center; color:var(--gray)">...</td></tr>`;
        tbody.innerHTML += `<tr style="background: #d1fae5;"><td><strong>#${myRank + 1}</strong></td><td><div style="display:flex; align-items:center; gap:10px;"><img src="https://ui-avatars.com/api/?name=${encodeURIComponent(s.name)}&background=random" style="width:24px; border-radius:50%">${s.name} (You)</div></td><td>${s.score} pts</td></tr>`;
    }
};

// --- EXPORT LOGIC ---
window.exportData = (type, section) => {
    let mode = section === 'attendance' ? currentAttendanceMode : currentLogMode;
    let logsForPeriod = [];
    let title = '';

    if (mode === 'monthly') {
        const dateVal = document.getElementById(section === 'attendance' ? 'attendance-month' : 'daily-log-month').value;
        const m = dateVal ? dateVal.substring(0, 7) : '';
        if (m) logsForPeriod = AppState.logs.filter(l => l.date && l.date.startsWith(m));
        title = `Monthly ${section === 'attendance' ? 'Attendance' : 'Log'} Summary (${m})`;
    } else {
        const dateVal = document.getElementById(section === 'attendance' ? 'attendance-week' : 'daily-log-week').value;
        const w = dateVal ? getISOWeekString(dateVal) : '';
        if (w) logsForPeriod = AppState.logs.filter(l => l.date && getISOWeekString(l.date) === w);
        title = `Weekly ${section === 'attendance' ? 'Attendance' : 'Log'} Summary (${w})`;
    }

    const headers = section === 'attendance' 
        ? ['Student', 'Present', 'Absent', 'Percentage'] 
        : ['Student', 'Sabaq History', 'Sabaqi History', 'Manzil History'];

    const rows = [];
    
    let filteredStudents = AppState.students;
    if (section === 'attendance') {
        const filterSelect = document.getElementById('filter-attendance-batch');
        const selectedBatch = filterSelect ? filterSelect.value : 'All';
        if (selectedBatch !== 'All') {
            filteredStudents = AppState.students.filter(s => s.batch === selectedBatch);
        }
    } else if (section === 'logs') {
        filteredStudents = AppState.students.filter(s => s.batch === 'Hifz');
    }

    // Sort students by ID to match UI tables
    const sortedStudents = [...filteredStudents].sort((a, b) => a.id.localeCompare(b.id));

    sortedStudents.forEach(student => {
        const studentLogs = logsForPeriod.filter(l => l.studentId === student.id);
        
        if (section === 'attendance') {
            const present = studentLogs.filter(l => l.attendance === 'Present').length;
            const absent = studentLogs.filter(l => l.attendance === 'Absent').length;
            const total = present + absent;
            const pct = total > 0 ? Math.round((present / total) * 100) : 0;
            rows.push([student.name, present, absent, `${pct}%`]);
        } else {
            let sabaqTexts = [];
            let sabaqiTexts = [];
            let manzilTexts = [];
            
            studentLogs.sort((a,b) => a.date.localeCompare(b.date)).forEach(l => {
                const dateStr = l.date.substring(5, 10);
                if (l.sabaq && l.sabaq !== 'Done') sabaqTexts.push(`${dateStr}: ${l.sabaq}`);
                if (l.sabaqi && l.sabaqi !== 'Done') sabaqiTexts.push(`${dateStr}: ${l.sabaqi}`);
                if (l.manzil && l.manzil !== 'Done') manzilTexts.push(`${dateStr}: ${l.manzil}`);
            });
            
            rows.push([
                student.name, 
                sabaqTexts.join('\n') || '-', 
                sabaqiTexts.join('\n') || '-', 
                manzilTexts.join('\n') || '-'
            ]);
        }
    });

    if (type === 'csv') {
        let csvContent = headers.join(',') + '\n';
        rows.forEach(rowArray => {
            let row = rowArray.join(',');
            csvContent += row + '\n';
        });
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement('a');
        const url = URL.createObjectURL(blob);
        link.setAttribute('href', url);
        link.setAttribute('download', `${title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}.csv`);
        link.style.visibility = 'hidden';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    } else if (type === 'pdf') {
        if (!window.jspdf || !window.jspdf.jsPDF) {
            alert('PDF Library not loaded yet. Please try again.');
            return;
        }
        const doc = new window.jspdf.jsPDF();
        doc.setFontSize(16);
        doc.text(title, 14, 15);
        
        doc.autoTable({
            head: [headers],
            body: rows,
            startY: 20,
            theme: 'grid',
            headStyles: { fillColor: [30, 64, 175] } // var(--primary)
        });
        
        doc.save(`${title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}.pdf`);
    }
};

document.getElementById('export-attendance-csv')?.addEventListener('click', () => window.exportData('csv', 'attendance'));
document.getElementById('export-attendance-pdf')?.addEventListener('click', () => window.exportData('pdf', 'attendance'));
document.getElementById('export-log-csv')?.addEventListener('click', () => window.exportData('csv', 'logs'));
document.getElementById('export-log-pdf')?.addEventListener('click', () => window.exportData('pdf', 'logs'));

// --- INITIALIZE ---
const todayIsoStr = new Date().toISOString().split('T')[0];
['attendance-date', 'attendance-week', 'attendance-month', 'daily-log-date', 'daily-log-week', 'daily-log-month'].forEach(id => {
    const el = document.getElementById(id);
    if (el && !el.value) el.value = todayIsoStr;
});

loadData(); 
