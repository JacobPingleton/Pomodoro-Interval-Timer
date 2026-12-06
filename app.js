'use strict';

const icons = {
  music: '<path d="M4 13v-1a8 8 0 0 1 16 0v1"/><rect x="4" y="12" width="4" height="7" rx="2"/><rect x="16" y="12" width="4" height="7" rx="2"/>',
  timer: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M9 2h6m3 4 1-1"/>',
  list: '<rect x="5" y="4" width="14" height="16" rx="2"/><path d="m8 9 1 1 2-2m2 1h3m-8 6h8"/>',
  chart: '<path d="M4 4v16h16M8 15v-3m4 3V7m4 8V9m4 6v-5"/>',
  settings: '<path d="M4 7h16m-16 5h16M4 17h16"/><circle cx="9" cy="7" r="2" fill="currentColor"/><circle cx="15" cy="12" r="2" fill="currentColor"/><circle cx="10" cy="17" r="2" fill="currentColor"/>',
  logout: '<path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4m4-12 4 4-4 4m-5-4h9"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="1"/>',
  play: '<path d="m8 5 11 7-11 7z" fill="currentColor" stroke-linejoin="round"/>',
  pause: '<path d="M9 5v14m6-14v14" stroke-width="3"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
  reset: '<path d="M4 11a8 8 0 1 1 2 6m-2-6V5m0 6h6"/>',
  x: '<path d="m6 6 12 12M18 6 6 18"/>',
  edit: '<path d="m4 16-1 5 5-1L20 8l-4-4ZM14 6l4 4"/>',
  trash: '<path d="M4 7h16m-10-3h4m4 3-1 13H7L6 7m4 4v5m4-5v5"/>',
  calendar: '<rect x="4" y="6" width="16" height="14" rx="2"/><path d="M8 4v4m8-4v4M4 11h16"/>',
  bell: '<path d="M18 9a6 6 0 0 0-12 0c0 5-2 5-2 7h16c0-2-2-2-2-7m-8 10a2 2 0 0 0 4 0"/>',
};
const icon = (name) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
const escape = (value) => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[ch]);
const app = document.querySelector('#app');
const dialog = document.querySelector('#dialog');
const notices = document.querySelector('#messages');
const demo = 'demo@interval.example';
const { modes, readDurations, makeTimer, finishTimer, validTaskTitle, spotifyPlaylistUrl } = IntervalCore;
const titles = {focus:'Focus timer',tasks:'Tasks',stats:'Dashboard',settings:'Settings',profile:'Profile'};
const priorities = { High:0, Medium:1, Low:2, '':3 };
const dateFormat = new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric'});
const dayFormat = new Intl.DateTimeFormat(undefined,{weekday:'short'});
const fullDate = new Intl.DateTimeFormat(undefined,{weekday:'long',month:'long',day:'numeric'});
const clockFormat = new Intl.DateTimeFormat(undefined,{hour:'numeric',minute:'2-digit'});
let model;
let saveNotice;
const defaultDurations = Object.fromEntries(Object.entries(modes).map(([id, mode]) => [id, mode.minutes]));
let route = '';
let sortBy = 'due';
let pendingReset = '';
let audio = null;

function dateKey(date = new Date()) {
  return [date.getFullYear(), date.getMonth()+1, date.getDate()].map(n => String(n).padStart(2,'0')).join('-');
}
function offsetDate(offset) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return d;
}
function sampleTask(id, title, description, priority, offset, done = false) {
  return {id, title, description, priority, due:dateKey(offsetDate(offset)), completedAt:done ? Date.now() - 35 * 60000 : null};
}
function durationFor(a, mode) {
  return a.settings.durations?.[mode] ?? modes[mode].minutes;
}
function newTimer(mode = 'focus', cycle = 0, a, cycleComplete = false) {
  return makeTimer(mode, cycle, a?.settings.durations, cycleComplete);
}
function account(name, email) {
  return {name, email, tasks:[], selected:null, sessions:[], settings:{sound:true, reminders:true}, reminded:{}, timer:newTimer()};
}
function sampleAccount() {
  const sample = account('Alex Morgan', demo);
  sample.tasks = [
    sampleTask('research','Outline research paper','Draft the thesis and section headings.','High',0),
    sampleTask('review','Review lecture notes','Summarize the key terms from class.','Medium',1),
    sampleTask('slides','Draft presentation slides','Sketch the opening and main sections.','Medium',3),
    sampleTask('inbox','Organize project files','Group notes, drafts, and references.','Low',5),
    sampleTask('reading','Read chapter 4','Highlight key points for discussion.','Low',-1,true),
  ];
  sample.selected = 'research';
  const counts = [2,1,3,0,2,1,2];
  for (const [index,count] of counts.entries()) {
    const d = offsetDate(index-6);
    for (let n=0;n<count;n++) {
      d.setHours(9, n*30, 0, 0);
      sample.sessions.push({at:d.getTime(), minutes:25, task:'Read chapter 4'});
    }
  }
  sample.timer.cycle = 2;
  return sample;
}
function getAccount() {
  if (!model?.active) return null;
  return model.active === demo ? model.demo : model.accounts[model.active] ?? null;
}
function persistWorkspace() {
  IntervalStorage.write(localStorage, model);
  saveNotice?.remove();
  saveNotice = null;
}
function save() {
  try {
    persistWorkspace();
    return true;
  } catch {
    if (!saveNotice) {
      saveNotice = document.createElement('div');
      saveNotice.className = 'toast';
      saveNotice.innerHTML = '<span>Changes are still in this tab. Check browser storage and retry.</span><button type="button" class="retry-save">Retry</button>';
      saveNotice.querySelector('button').addEventListener('click', () => {
        if (save()) toast('Changes saved.');
      });
      notices.append(saveNotice);
    }
    return false;
  }
}
function loadWorkspace() {
  try {
    model = IntervalStorage.read(localStorage);
  } catch {
    app.innerHTML = `<main class="content"><section class="card settings-card load-error">
      <h1>Workspace unavailable</h1><p>Interval could not load your browser data. Check that browser storage is available, then retry.</p>
      <button type="button" class="btn primary" id="retry-load">Retry loading</button></section></main>`;
    app.querySelector('#retry-load').addEventListener('click', loadWorkspace);
    return;
  }
  showRoute(false);
  tick();
  reminders(getAccount());
}
function initials(name) {
  return escape(name.trim().split(/\s+/).slice(0,2).map(word => word[0]).join('').toUpperCase());
}
function dueText(due) {
  if (!due) return 'No due date';
  if (due === dateKey()) return 'Today';
  if (due === dateKey(offsetDate(1))) return 'Tomorrow';
  return dateFormat.format(new Date(due + 'T12:00:00'));
}
function metrics(a) {
  const today = dateKey();
  const sessions = a.sessions.filter(s => dateKey(new Date(s.at)) === today);
  return [sessions.length, sessions.reduce((n,s) => n + s.minutes,0), a.tasks.filter(t => t.completedAt && dateKey(new Date(t.completedAt)) === today).length];
}
function formatMinutes(n) {
  const hours = Math.floor(n/60);
  const minutes = n%60;
  if (!hours) return `${minutes}m`;
  return minutes ? `${hours}h ${minutes}m` : `${hours}h`;
}
function orderedTasks(a) {
  const due = (x,y) => (x.due || '9999').localeCompare(y.due || '9999');
  const rank = (x,y) => priorities[x.priority] - priorities[y.priority];
  return a.tasks.filter(t => !t.completedAt).sort(sortBy === 'due' ? (x,y) => due(x,y) || rank(x,y) : (x,y) => rank(x,y) || due(x,y));
}
function selectedTask(a) {
  return a.tasks.find(t => t.id === a.selected && !t.completedAt);
}
function toast(message, persistent = false) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.innerHTML = `<span>${escape(message)}</span><button type="button" aria-label="Dismiss notification">×</button>`;
  el.querySelector('button').addEventListener('click', () => el.remove());
  notices.append(el);
  if (!persistent) setTimeout(() => el.remove(), 6000);
}
function reminders(a) {
  if (!a?.settings.reminders) return;
  const today = dateKey();
  const tomorrow = dateKey(offsetDate(1));
  const due = a.tasks.filter(t => !t.completedAt && [today,tomorrow].includes(t.due) && a.reminded[t.id] !== today);
  for (const task of due) {
    toast(`${task.title} is due ${task.due === today ? 'today' : 'tomorrow'}.`);
    a.reminded[task.id] = today;
  }
  if (due.length) save();
}
function go(next) {
  if (location.hash === '#' + next) {
    showRoute();
  } else if (location.protocol === 'file:') {
    location.hash = next;
  } else {
    history.pushState(null, '', '#' + next);
    showRoute();
  }
}
function showRoute(focus = true) {
  if (!model) return;
  const a = getAccount();
  const requested = location.hash.slice(1);
  route = a ? (Object.hasOwn(titles,requested) ? requested : 'focus') : (['login','register','forgot','reset'].includes(requested) ? requested : 'login');
  if (route === 'reset' && !pendingReset) route = 'forgot';
  if (route !== requested && location.protocol !== 'file:') history.replaceState(null,'','#'+route);
  if (dialog.open) dialog.close();
  render();
  if (focus) app.querySelector('h1')?.focus();
}
addEventListener('hashchange', () => showRoute());

const brand = () => `<div class="brand"><span class="brand-mark">${icon('timer')}</span><span>Interval</span></div>`;
const btn = (label, action, symbol = '', options = '') => `<button type="button" class="btn" data-action="${action}" ${options}>${symbol ? icon(symbol) : ''}${label}</button>`;
const primary = (label, action, symbol = '', options = '') => btn(label,action,symbol,options).replace('class="btn"','class="btn primary"');
const link = (label, action, options = '') => `<button type="button" class="link" data-action="${action}" ${options}>${label}</button>`;
const iconButton = (label, action, symbol, options = '') => `<button type="button" class="icon-btn" data-action="${action}" aria-label="${label}" title="${label}" ${options}>${icon(symbol)}</button>`;
const label = (text, inner) => `<label class="field">${text}${inner}</label>`;
const formError = '<p class="form-error" role="alert"></p>';
const submit = (text) => `<button type="submit" class="btn primary">${text}</button>`;
function heading(kicker,title,desc,extra = '') {
  return `<header class="page-head"><div><div class="eyebrow">${kicker}</div><h1 tabindex="-1">${title}</h1>${desc ? `<p>${desc}</p>` : ''}</div>${extra}</header>`;
}
function render() {
  const a = getAccount();
  if (!a) {
    app.innerHTML = auth();
    return;
  }
  const nav = (id,symbol) => `<button data-go="${id}" ${route === id ? 'aria-current="page"' : ''} title="${titles[id]}">${icon(symbol)}<span>${titles[id]}</span></button>`;
  const views = {focus, tasks, stats, settings, profile};
  app.innerHTML = `<div class="shell">
    <aside class="sidebar">${brand()}<div class="nav-caption">Workspace</div>
      <nav class="nav" aria-label="Workspace">${nav('focus','timer')}${nav('tasks','list')}${nav('stats','chart')}${nav('settings','settings')}</nav>
      <div class="side-bottom">
        <button class="side-link" data-action="logout" title="Log out">${icon('logout')}<span>Log out</span></button>
        <button class="side-link account-link" data-go="profile" title="Profile"><span class="avatar">${initials(a.name)}</span><span>${escape(a.name)}</span></button>
      </div>
    </aside>
    <div class="main"><header class="topbar"><span>${titles[route]}</span><button type="button" class="avatar" data-go="profile" aria-label="Open profile">${initials(a.name)}</button></header>
    <main class="content">${views[route](a)}</main></div></div>`;
  if (route === 'focus') paintClock();
}
function auth() {
  const info = {
    login:['Welcome back','Log in to your workspace.','Log in'],
    register:['Create your account','Set up your workspace for tasks and focus sessions.','Create account'],
    forgot:['Forgot your password?','Enter your email to request a password reset link.','Request reset link'],
    reset:['Choose a new password','Your new password needs at least 8 characters.','Reset password'],
  }[route];
  let fields = '';
  if (route === 'register') fields += label('Display name','<input name="name" maxlength="60" autocomplete="name" required placeholder="Alex Morgan">');
  if (route !== 'reset') fields += label('Email address','<input type="email" name="email" autocomplete="email" required placeholder="you@example.com">');
  if (route !== 'forgot') {
    const isLogin = route === 'login';
    fields += label('Password',`<input type="password" name="password" autocomplete="${isLogin ? 'current-password':'new-password'}" required ${isLogin ? '' : 'minlength="8"'} placeholder="${isLogin ? 'Enter your password':'At least 8 characters'}">`);
  }
  const switcher = (msg,destination,name) => `<p class="auth-switch">${msg} <button type="button" class="link" data-go="${destination}">${name}</button></p>`;
  return `<div class="auth"><aside class="auth-art">${brand()}
      <div class="auth-rings" aria-hidden="true"><div><strong>25:00</strong><span>FOCUS SESSION</span></div></div>
      <div class="auth-copy"><h2>One task at a time.</h2><p>Plan your work, focus for 25 minutes, then take a break.</p></div>
    </aside>
    <main class="auth-main"><div class="auth-content"><div class="eyebrow">Pomodoro workspace</div><h1 tabindex="-1">${info[0]}</h1><p>${info[1]}</p>
      <form data-form="${route}" novalidate>${fields}${formError}${route === 'login' ? '<button type="button" class="link" data-go="forgot" style="justify-self:end">Forgot password?</button>' : ''}${submit(info[2])}</form>
      <div id="reset-result"></div>
      ${route === 'login' ? switcher('New to Interval?','register','Create an account') : switcher('','login','Back to login')}
      ${route === 'login' ? `<div class="demo-box"><p>Explore with sample tasks and focus history. Use fictional details when testing accounts.</p>${btn('Open demo workspace','demo', 'target')}</div>` : ''}
    </div></main></div>`;
}
function badge(priority) {
  return `<span class="badge ${priority.toLowerCase() || 'none'}">${priority || 'No priority'}</span>`;
}
function focusMusic(a) {
  const playlist = spotifyPlaylistUrl(a.settings.spotifyPlaylist);
  return `<section class="card focus-music" aria-labelledby="focus-music-title">
    <div class="focus-music-header"><div class="icon-tile">${icon('music')}</div><div>
      <h2 id="focus-music-title">Focus music</h2>
      <p>${playlist ? 'Spotify opens in a new tab while your timer keeps running.' : 'Save a Spotify playlist to play during focus sessions.'}</p>
    </div></div>
    <div class="focus-music-actions">
      ${playlist ? `<a class="btn open-spotify" href="${playlist}" target="_blank" rel="noopener noreferrer">Open in Spotify</a>` : ''}
      ${playlist ? link('Change playlist','edit-playlist') : btn('Add Spotify playlist','edit-playlist','plus')}
    </div>
  </section>`;
}
function focus(a) {
  const t = a.timer;
  const assigned = selectedTask(a);
  const timerTask = t.status === 'running' || t.status === 'paused' ? t.task : assigned?.title;
  const list = orderedTasks(a);
  const [sessions,minutes,done] = metrics(a);
  const action = t.status === 'running' ? ['Pause','pause','pause'] : t.status === 'paused' ? ['Resume','start','play'] : ['Start','start','play'];
  const active = t.status === 'running' || t.status === 'paused';
  return `${heading('Workspace','Focus timer','Choose a task or start a focus session on its own.',primary('New task','new-task','plus'))}
    <div class="focus-grid"><section class="card timer ${t.mode}" aria-label="Pomodoro timer">
      <div class="timer-label"><strong>${icon('timer')} Pomodoro timer</strong><span id="timer-status">${({ready:'Ready',running:'Running',paused:'Paused',stopped:'Stopped'})[t.status]}</span></div>
      <div class="mode-tabs" aria-label="Timer mode">${Object.entries(modes).map(([id,mode]) => `<button type="button" data-action="mode" data-id="${id}" aria-pressed="${id === t.mode}">${mode.label}<small>${active && id === t.mode && t.duration ? t.duration / 60 : durationFor(a, id)} min</small></button>`).join('')}</div>
      <div class="clock"><svg viewBox="0 0 268 268" aria-hidden="true"><circle class="track" cx="134" cy="134" r="109" fill="none" stroke-width="5"/><circle class="progress" id="progress-ring" cx="134" cy="134" r="109" fill="none" stroke-width="5" stroke-linecap="round" pathLength="100" stroke-dasharray="100" transform="rotate(-90 134 134)"/></svg>
      <div class="clock-center"><span class="time" id="remaining" role="timer"></span><span class="clock-mode">${modes[t.mode].label}</span></div></div>
      <div class="timer-buttons">${primary(action[0],action[1],action[2])}${btn('Stop','stop','stop',active ? '' : 'disabled')}${btn('Reset','reset-timer','reset')}</div>
      <div class="timer-foot"><div class="cycle-dots" aria-hidden="true">${[0,1,2,3].map((_,i) => `<span class="${i < t.cycle || t.cycleComplete ? 'done' : i === t.cycle ? 'current' : ''}"></span>`).join('')}</div><span>${t.cycleComplete ? 'Cycle complete' : `${t.cycle} of 4 focus sessions complete`}</span></div>
    </section>
    <div class="focus-side">
      <section class="card current-task"><div class="icon-tile">${icon('target')}</div><div><div class="eyebrow">${active && t.mode === 'focus' ? 'In this session' : 'Selected task'}</div><h3>${escape((active && t.mode === 'focus' ? timerTask : assigned?.title) || 'No task selected')}</h3></div>${assigned ? iconButton('Clear selected task','clear-task','x') : ''}</section>
      ${focusMusic(a)}
      <section class="card panel"><div class="panel-title"><h2>Task queue</h2><span class="number">${list.length} open</span></div>
        ${list.length ? `<div class="queue">${list.slice(0,4).map(task => `<button type="button" class="queue-row" data-action="select-task" data-id="${task.id}" aria-pressed="${a.selected === task.id}">${icon(a.selected === task.id ? 'check' : 'target')}<div><strong>${escape(task.title)}</strong><small>${escape(dueText(task.due))}</small></div>${badge(task.priority)}</button>`).join('')}</div>` : '<p class="empty">Your queue is clear. Add a task to plan your next session.</p>'}
        <div class="queue-foot"><button type="button" class="link" data-go="tasks">Manage tasks</button></div>
      </section>
      <section class="card summary"><div class="panel-title"><h2>Today at a glance</h2><button class="link" type="button" data-go="stats" style="font-size:.78rem">View stats</button></div><div class="mini-metrics">
        <div><strong>${sessions}</strong><span>Focus sessions</span></div><div><strong>${formatMinutes(minutes)}</strong><span>Focus time</span></div><div><strong>${done}</strong><span>Tasks done</span></div>
      </div></section>
    </div></div>`;
}
function taskTable(list, a, completed) {
  if (!list.length) return `<p class="empty">${completed ? 'Completed tasks will appear here.' : 'No open tasks. Add one to your queue.'}</p>`;
  return `<div class="table-scroll"><table><thead><tr><th scope="col">Task</th><th scope="col">Priority</th><th scope="col">Due date</th><th scope="col" style="text-align:right">Actions</th></tr></thead><tbody>
    ${list.map(t => `<tr><td><strong>${escape(t.title)}</strong>${t.description ? `<small>${escape(t.description)}</small>` : ''}</td><td>${badge(t.priority)}</td><td>${escape(dueText(t.due))}</td>
    <td><div class="cell-actions">${completed ? link('Reopen','toggle-task',`data-id="${t.id}"`) : a.selected === t.id ? link('Selected','clear-task', 'title="Clear selected task"') : link('Select for focus','select-task',`data-id="${t.id}"`)}
    ${completed ? '' : iconButton('Mark complete','toggle-task','check',`data-id="${t.id}"`)}
    ${iconButton('Edit task','edit-task','edit',`data-id="${t.id}"`)}${iconButton('Delete task','delete-task','trash',`data-id="${t.id}"`)}</div></td></tr>`).join('')}
    </tbody></table></div>`;
}
function tasks(a) {
  const open = orderedTasks(a);
  const done = a.tasks.filter(t => t.completedAt).sort((x,y) => y.completedAt - x.completedAt);
  return `${heading('Workspace','Tasks','Organize your work and choose what to focus on next.',primary('New task','new-task','plus'))}
    <section class="card table-card"><div class="table-top"><h2>Open tasks (${open.length})</h2><label>Sort by <select id="sort-order"><option value="due" ${sortBy === 'due' ? 'selected' : ''}>Due date</option><option value="priority" ${sortBy === 'priority' ? 'selected' : ''}>Priority</option></select></label></div>${taskTable(open,a,false)}</section>
    <section class="card table-card"><div class="table-top"><h2>Completed tasks (${done.length})</h2></div>${taskTable(done,a,true)}</section>`;
}
function stats(a) {
  const [n,m,d] = metrics(a);
  const days = Array.from({length:7},(_,i) => offsetDate(i-6));
  const counts = days.map(day => a.sessions.filter(s => dateKey(new Date(s.at)) === dateKey(day)).reduce((sum,s) => sum+s.minutes,0));
  const max = Math.max(...counts,25);
  function metric(symbol,value,text) {
    return `<div class="card metric"><div class="icon-tile">${icon(symbol)}</div><strong>${value}</strong><span>${text}</span></div>`;
  }
  const hasHistory = a.sessions.length || a.tasks.some(t => t.completedAt);
  const historyRows = [...a.sessions].sort((x,y) => y.at - x.at).slice(0,8).map(s => {
    const d = new Date(s.at);
    return `<tr><td>${escape(dateFormat.format(d))} · ${escape(clockFormat.format(d))}</td><td>${formatMinutes(s.minutes)}</td><td>${escape(s.task || 'No task')}</td></tr>`;
  }).join('');
  return `${heading('Workspace','Productivity dashboard','See how much time you spent focusing and what you finished.')}
    ${hasHistory ? `<section class="metrics" aria-label="Today’s productivity">${metric('timer',n,'Focus sessions today')}${metric('chart',formatMinutes(m),'Focus time today')}${metric('check',d,'Tasks completed today')}</section>` : ''}
    <section class="card dashboard-chart"><div class="panel-title"><h2>Weekly focus time</h2><span class="number">${dateFormat.format(days[0])} – ${dateFormat.format(days[6])}</span></div>
      ${counts.some(Boolean) ? `<div class="chart" role="list" aria-label="Focus minutes across the last seven days">${days.map((day,i) => `<div class="bar-group" role="listitem" aria-label="${fullDate.format(day)}, ${counts[i]} minutes"><div class="bar-value">${counts[i]}m<i style="height:${Math.round(counts[i]/max*111)}px"></i></div><div class="bar-label">${dayFormat.format(day)}</div></div>`).join('')}</div>` : '<p class="empty">Complete a focus session to see your focus time for the last seven days.</p>'}
    </section>
    <section class="card table-card"><div class="table-top"><h2>Recent focus sessions</h2></div>
      ${historyRows ? `<div class="table-scroll"><table><thead><tr><th scope="col">Completed</th><th scope="col">Duration</th><th scope="col">Task</th></tr></thead><tbody>${historyRows}</tbody></table></div>` : '<p class="empty">Your first completed focus session will appear here.</p>'}
    </section>`;
}
function settings(a) {
  const preference = (id,title,message) => `<label class="setting-row"><span><strong>${title}</strong><small>${message}</small></span><input type="checkbox" data-pref="${id}" ${a.settings[id] ? 'checked' : ''}></label>`;
  return `${heading('Workspace','Settings','Set your focus rhythm and choose which alerts to receive.')}
    <div class="settings-grid">
      <section class="card settings-card"><div class="icon-tile settings-icon">${icon('timer')}</div><h2>Timer durations</h2>
      <p>Set each mode to 1–120 minutes. An active or paused countdown keeps its original duration.</p>
      <form data-form="durations" novalidate>
        <div class="duration-fields">${Object.entries(modes).map(([id,mode]) => label(mode.label,`<input type="number" name="${id}" min="1" max="120" step="1" required value="${durationFor(a,id)}"><small>minutes</small>`)).join('')}</div>
        ${formError}<div class="settings-actions">${submit('Save durations')}${btn('Restore defaults','restore-durations')}</div>
        <p class="settings-hint">After four completed focus sessions, Interval switches to a long break.</p>
      </form></section>
      <section class="card settings-card"><div class="icon-tile settings-icon">${icon('bell')}</div><h2>Notifications</h2><p>A visible message appears whenever a focus session or break ends.</p>
      ${preference('sound','Completion sound','Play a chime when a focus session or break ends.')}${preference('reminders','Deadline reminders','Show a reminder for open tasks due today or tomorrow.')}</section>
    </div>`;
}
function updateDurations(a, durations) {
  a.settings.durations = durations;
  const t = a.timer;
  if (t.status === 'ready' || t.status === 'stopped') {
    a.timer = newTimer(t.mode,t.cycle,a,t.cycleComplete);
  }
}
function profile(a) {
  return `${heading('Account','Profile','Update your display name or log out.')}
    <div class="settings-grid"><section class="card settings-card"><div class="avatar profile-avatar">${initials(a.name)}</div><h2>Personal details</h2><p>Your display name appears in your workspace.</p>
     <form data-form="profile" novalidate>${label('Display name',`<input name="name" maxlength="60" required value="${escape(a.name)}">`)}${label('Email address',`<input type="email" readonly value="${escape(a.email)}">`)}${formError}<div>${submit('Save changes')}</div></form>
    </section><section class="card settings-card"><h2>Account session</h2><p>You stay signed in on this browser until you log out.</p>${btn('Log out','logout','logout')}</section></div>`;
}
function openDialog(title, body) {
  dialog.innerHTML = `<div class="dialog-header"><h2 id="dialog-title">${title}</h2>${iconButton('Close dialog','close-dialog','x')}</div>${body}`;
  if (!dialog.open) dialog.showModal();
}
function playlistEditor(a) {
  const playlist = spotifyPlaylistUrl(a.settings.spotifyPlaylist);
  openDialog(playlist ? 'Change Spotify playlist' : 'Add Spotify playlist', `<form data-form="spotify-playlist" novalidate>
    ${label('Spotify playlist link', `<input name="playlist" type="url" maxlength="2048" required placeholder="https://open.spotify.com/playlist/…" value="${escape(playlist)}"><small>In Spotify, open a playlist and choose Share → Copy link to playlist.</small>`)}
    ${formError}
    <div class="dialog-actions">
      ${btn('Cancel','close-dialog')}${submit('Save playlist')}
      ${playlist ? '<button type="submit" class="link" value="remove">Remove playlist</button>' : ''}
    </div></form>`);
  dialog.querySelector('[name="playlist"]').focus();
}
function taskEditor(t) {
  const options = Object.keys(priorities).reverse().map(p => `<option value="${p}" ${(t?.priority ?? '') === p ? 'selected' : ''}>${p || 'No priority'}</option>`).join('');
  openDialog(t ? 'Edit task' : 'New task',`<form data-form="task" data-id="${t?.id || ''}" novalidate>
    ${label('Title',`<input name="title" required maxlength="100" placeholder="What are you working on?" value="${escape(t?.title)}">`)}
    ${label('Description (optional)',`<textarea name="description" placeholder="Add a few details">${escape(t?.description)}</textarea>`)}
    <div class="field-grid">${label('Priority',`<select name="priority">${options}</select>`)}${label('Due date','<input type="date" name="due" value="'+escape(t?.due)+'">')}</div>
    ${formError}<div class="dialog-actions">${btn('Cancel','close-dialog')}${submit(t ? 'Save changes' : 'Create task')}</div></form>`);
  dialog.querySelector('[name="title"]').focus();
}
function confirmTask(t) {
  openDialog('Delete task?',`<p>Delete <strong>${escape(t.title)}</strong> from your task list?</p><div class="dialog-actions">${btn('Cancel','close-dialog')}<button class="btn danger" type="button" data-action="confirm-delete" data-id="${t.id}">Delete task</button></div>`);
  dialog.querySelector('[data-action="close-dialog"].btn').focus();
}
function secondsLeft(t) {
  return IntervalCore.secondsLeft(t, Date.now());
}
function paintClock() {
  const display = document.querySelector('#remaining');
  if (!display) return;
  const t = getAccount().timer;
  const remaining = secondsLeft(t);
  display.textContent = [Math.floor(remaining/60), remaining%60].map(n => String(n).padStart(2,'0')).join(':');
  document.querySelector('#progress-ring').style.strokeDashoffset = 100 * (1 - remaining/(t.duration ?? modes[t.mode].minutes * 60));
}
function prepareAudio() {
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') audio.resume().catch(() => {});
  } catch {}
}
function chime() {
  if (!audio || audio.state !== 'running') return;
  const now = audio.currentTime;
  [659,880].forEach((frequency,i) => {
    const osc = audio.createOscillator();
    const amp = audio.createGain();
    const start = now + i * .15;
    osc.frequency.value = frequency;
    amp.gain.setValueAtTime(.0001,start);
    amp.gain.exponentialRampToValueAtTime(.11,start+.025);
    amp.gain.exponentialRampToValueAtTime(.0001,start+.27);
    osc.connect(amp);
    amp.connect(audio.destination);
    osc.start(start);
    osc.stop(start+.28);
  });
}
function tick() {
  const a = getAccount();
  if (!a || a.timer.status !== 'running') return;
  const t = a.timer;
  const result = finishTimer(t, Date.now(), a.settings.durations);
  if (!result) {
    paintClock();
    return;
  }
  if (result.session) a.sessions.push(result.session);
  a.timer = result.timer;
  if (a.settings.sound) chime();
  toast(`${modes[t.mode].label} complete. ${modes[a.timer.mode].label} is ready to start.`,true);
  save();
  if (['focus','stats'].includes(route)) render();
}
function timerAction(a,action,id) {
  tick();
  const t = a.timer;
  if (action === 'mode') {
    if (t.mode === id) return;
    if (t.status === 'running' || t.status === 'paused') {
      openDialog('Switch timer mode?',`<p>Your current countdown will end. A partially completed focus session won’t be recorded.</p><div class="dialog-actions">${btn('Cancel','close-dialog')}${primary('Switch mode','confirm-mode','',`data-id="${id}"`)}</div>`);
      return;
    }
    a.timer = newTimer(id,t.cycle,a);
  }
  if (action === 'confirm-mode') {
    dialog.close();
    a.timer = newTimer(id,t.cycle,a);
  }
  if (action === 'start') {
    if (a.settings.sound) prepareAudio();
    if (t.status === 'stopped') {
      t.duration = durationFor(a,t.mode) * 60;
      t.remaining = t.duration;
    }
    if (t.status !== 'paused') t.task = t.mode === 'focus' ? selectedTask(a)?.title ?? null : null;
    t.endsAt = Date.now() + t.remaining * 1000;
    t.status = 'running';
  }
  if (action === 'pause' || action === 'stop') {
    t.remaining = secondsLeft(t);
    t.endsAt = 0;
    t.status = action === 'pause' ? 'paused' : 'stopped';
  }
  if (action === 'reset-timer') a.timer = newTimer(t.mode,t.cycle,a,t.cycleComplete);
  save();
  render();
  app.querySelector('.timer-buttons .primary')?.focus();
}
async function hashPassword(password, salt) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:new TextEncoder().encode(salt),iterations:100000}, key, 256);
  return Array.from(new Uint8Array(bits)).map(n => n.toString(16).padStart(2,'0')).join('');
}
function signIn(email, showReminders = true) {
  const previous = model.active;
  model.active = email;
  try {
    persistWorkspace();
  } catch {
    model.active = previous;
    throw new Error('Workspace could not be saved');
  }
  go('focus');
  if (showReminders) reminders(getAccount());
}
function editState(a,message) {
  const saved = save();
  render();
  if (message && saved) toast(message);
}
function handleClick(event) {
  const control = event.target.closest('button');
  if (!control) return;
  if (control.dataset.go) {
    go(control.dataset.go);
    return;
  }
  const {action,id} = control.dataset;
  if (action === 'demo') {
    model.demo ??= sampleAccount();
    try {
      signIn(demo);
    } catch {
      toast('Could not open the demo. Check browser storage and try again.');
    }
    return;
  }
  if (action === 'close-dialog') {
    dialog.close();
    return;
  }
  const a = getAccount();
  if (!a || !action) return;
  if (action === 'edit-playlist') {
    playlistEditor(a);
    return;
  }
  if (action === 'restore-durations') {
    const form = control.closest('form');
    for (const [id, minutes] of Object.entries(defaultDurations)) {
      form.elements[id].value = minutes;
    }
    form.querySelector('.form-error').textContent = '';
    return;
  }
  const task = a.tasks.find(t => t.id === id);
  if (action === 'logout') {
    model.active = '';
    pendingReset = '';
    notices.replaceChildren();
    saveNotice = null;
    save();
    go('login');
    return;
  }
  if (action === 'new-task' || action === 'edit-task') taskEditor(task);
  if (action === 'delete-task' && task) confirmTask(task);
  if (action === 'confirm-delete' && task) {
    a.tasks = a.tasks.filter(t => t.id !== id);
    if (a.selected === id) a.selected = null;
    dialog.close();
    editState(a,'Task deleted.');
  }
  if (action === 'toggle-task' && task) {
    task.completedAt = task.completedAt ? null : Date.now();
    if (task.completedAt && a.selected === id) a.selected = null;
    editState(a,task.completedAt ? 'Task completed.' : 'Task reopened.');
  }
  if (action === 'select-task' && task && !task.completedAt) {
    a.selected = id;
    editState(a);
  }
  if (action === 'clear-task') {
    a.selected = null;
    editState(a);
  }
  if (['mode','confirm-mode','start','pause','stop','reset-timer'].includes(action)) timerAction(a,action,id);
}
async function handleForm(event) {
  const form = event.target;
  const type = form.dataset.form;
  if (!type) return;
  event.preventDefault();
  const values = Object.fromEntries(new FormData(form));
  const error = (text) => { form.querySelector('.form-error').textContent = text; };
  const name = values.name?.trim();
  const email = values.email?.trim().toLowerCase();
  const a = getAccount();
  if (type === 'spotify-playlist' && a) {
    const remove = event.submitter?.value === 'remove';
    const playlist = spotifyPlaylistUrl(values.playlist);
    if (!remove && !playlist) return error('Paste a Spotify playlist link from open.spotify.com.');

    const previous = a.settings;
    a.settings = { ...previous };
    if (remove) delete a.settings.spotifyPlaylist;
    else a.settings.spotifyPlaylist = playlist;
    try {
      persistWorkspace();
    } catch {
      a.settings = previous;
      return error('Could not save this change. Check browser storage and try again.');
    }
    dialog.close();
    render();
    app.querySelector('.focus-music [data-action="edit-playlist"]')?.focus();
    toast(remove ? 'Spotify playlist removed.' : 'Spotify playlist saved.');
    return;
  }
  if (type === 'durations' && a) {
    const durations = readDurations(values);
    if (!durations) return error('Enter a whole number from 1 to 120 for each duration.');
    const previousSettings = { ...a.settings };
    const previousTimer = a.timer;
    updateDurations(a, durations);
    try {
      persistWorkspace();
    } catch {
      a.settings = previousSettings;
      a.timer = previousTimer;
      return error('Could not save durations. Check browser storage and select Save durations again.');
    }
    error('');
    toast('Timer durations saved.');
    return;
  }
  if (type === 'task') {
    if (!a) return;
    const title = values.title.trim();
    if (!validTaskTitle(title)) return error('Enter a task title of 1 to 100 characters.');
    if (!form.elements.due.validity.valid) return error('Enter a valid due date.');
    const old = a.tasks.find(t => t.id === form.dataset.id);
    const fields = {title,description:values.description.trim(),priority:values.priority,due:values.due};
    const previous = a.tasks;
    a.tasks = old
      ? previous.map(task => task.id === old.id ? { ...task, ...fields } : task)
      : [...previous, { id:crypto.randomUUID(), ...fields, completedAt:null }];
    try {
      persistWorkspace();
    } catch {
      a.tasks = previous;
      return error('Could not save the task. Check browser storage, then submit again. Your draft is still here.');
    }
    dialog.close();
    render();
    toast(old ? 'Task updated.' : 'Task created.');
    return;
  }
  if (type === 'profile') {
    if (!a) return;
    if (!name) return error('Enter a display name.');
    a.name = name;
    return editState(a,'Profile saved.');
  }
  if (type === 'login') {
    const record = model.accounts[email];
    if (!record?.salt || !values.password) return error('Email or password is incorrect.');
    try {
      if (record.password !== await hashPassword(values.password,record.salt)) return error('Email or password is incorrect.');
      if (form.isConnected) signIn(email);
    } catch { error('This browser could not sign you in.'); }
    return;
  }
  if (type === 'register' || type === 'forgot') {
    if (!email || !form.elements.email.validity.valid) return error('Enter a valid email address.');
  }
  if (type === 'forgot') {
    pendingReset = email;
    error('');
    document.querySelector('#reset-result').innerHTML = '<div class="demo-box"><p>If an account exists, it would receive a reset email. Use the simulated email link to preview that step.</p><a class="link" href="#reset">Open demo reset link</a></div>';
    return;
  }
  if (!values.password || values.password.length < 8) return error('Use at least 8 characters for your password.');
  if (type === 'register' && !name) return error('Enter a display name.');
  if (type === 'register' && (model.accounts[email] || email === demo)) return error('This email is already registered.');
  const submitter = event.submitter;
  if (submitter) submitter.disabled = true;
  try {
    const salt = crypto.randomUUID();
    const password = await hashPassword(values.password,salt);
    if (!form.isConnected) return;
    if (type === 'register') {
      if (model.accounts[email]) return error('This email is already registered.');
      model.accounts[email] = {...account(name,email),salt,password};
      try {
        signIn(email);
      } catch (err) {
        delete model.accounts[email];
        throw err;
      }
    } else if (type === 'reset') {
      const record = model.accounts[pendingReset];
      if (record) {
        model.accounts[pendingReset] = { ...record, salt, password };
        try {
          persistWorkspace();
        } catch (err) {
          model.accounts[pendingReset] = record;
          throw err;
        }
      }
      pendingReset = '';
      go('login');
      toast('If the demo account exists, its password has been updated.');
    }
  } catch {
    error('Could not save the account change. Check browser storage and submit again.');
  } finally {
    if (submitter) submitter.disabled = false;
  }
}
document.addEventListener('click', handleClick);
document.addEventListener('submit', handleForm);
document.addEventListener('change', event => {
  const control = event.target;
  const a = getAccount();
  if (!a) return;
  if (control.id === 'sort-order') {
    sortBy = control.value;
    render();
    document.querySelector('#sort-order')?.focus();
  }
  if (control.dataset.pref) {
    a.settings[control.dataset.pref] = control.checked;
    if (control.dataset.pref === 'sound' && control.checked) prepareAudio();
    if (save()) toast('Notification preferences saved.');
    if (control.dataset.pref === 'reminders' && control.checked) reminders(a);
  }
});
loadWorkspace();
setInterval(tick,250);
setInterval(() => reminders(getAccount()),3600000);
