import React, { useState, useEffect, useCallback, useRef, lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import {
  CalendarDays,
  UsersRound,
  ShieldCheck,
  LogOut,
  Bell,
  ArrowRight,
  RotateCw,
  Sun,
  Moon,
} from 'lucide-react';
import { client, rpc, dbSelect, reportError } from './supabase.js';
import { ScheduleTab } from './components/ScheduleTab.jsx';
const ScheduleReviewTab = lazy(() =>
  import('./screens/admin/schedule-review/ScheduleReviewTab.jsx').then((m) => ({
    default: m.ScheduleReviewTab,
  })),
);
import { Spinner } from './components/Toast.jsx';
import { canReview } from './lib/perm.js';
import { hasAdminAccess, roleLabel } from './utils.js';
import { triggerAdminRefresh } from './lib/adminRefresh.js';
import {
  clearScheduleSettingsCache,
  hydrateScheduleSettings,
  settingsForLead,
} from './lib/scheduleSettings.js';
import { collectPagedRows } from './lib/pagedRows.js';
import { applyTheme } from './data.js';
import './base.css';
import './shell.css';

function Brand() {
  return (
    <div className="brand">
      <span>
        <CalendarDays size={23} />
      </span>
      Доступность
    </div>
  );
}
function Login() {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    const address = email.trim().toLowerCase();
    try {
      if (!sent) {
        const { error } = await client.auth.signInWithOtp({
          email: address,
          options: { shouldCreateUser: false },
        });
        // Show the same response for an unknown address and for an invited member.
        if (error && (!error.status || error.status >= 500 || error.status === 429)) throw error;
        setSent(true);
      } else {
        const { error } = await client.auth.verifyOtp({
          email: address,
          token: code.trim(),
          type: 'email',
        });
        if (error) throw error;
      }
    } catch (err) {
      setError(
        err.status === 429
          ? 'Подождите минуту перед повторной попыткой.'
          : sent
            ? 'Проверьте код и срок его действия.'
            : 'Письмо не отправлено. Попробуйте позже.',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="entry">
      <div className="entry-card">
        <section className="welcome">
          <Brand />
          <div>
            <h1>
              Календарь
              <br />
              команды
            </h1>
            <p>
              Отмечайте удобные дни и время. Имя и интервалы видны руководителям вашей команды, назначенному
              наставнику и администраторам.
            </p>
          </div>
          <div className="illustration" aria-hidden="true">
            {['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map((d, i) => (
              <div key={d}>
                <b>{d}</b>
                <i style={{ height: [42, 60, 32, 53, 40, 0, 0][i], top: [35, 22, 49, 27, 35, 0, 0][i] }} />
              </div>
            ))}
          </div>
        </section>
        <form onSubmit={submit}>
          <span className="overline">
            <ShieldCheck size={17} /> Вход по приглашению
          </span>
          <h2>{sent ? 'Проверьте почту' : 'Войти в календарь'}</h2>
          <p>
            {sent
              ? 'Если адрес приглашён, код придёт на ' + email + '. Он действует 10 минут.'
              : 'Введите адрес, для которого получили приглашение.'}
          </p>
          {sent ? (
            <label>
              Код из письма
              <input
                inputMode="numeric"
                autoComplete="one-time-code"
                autoFocus
                pattern="[0-9]{6,10}"
                maxLength={10}
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
            </label>
          ) : (
            <label>
              Электронная почта
              <input
                type="email"
                required
                placeholder="name@example.com"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
          )}
          {error && <p role="alert">{error}</p>}
          <button className="primary" disabled={busy}>
            {busy ? 'Подождите…' : sent ? 'Подтвердить' : 'Получить код'}
            <ArrowRight size={18} />
          </button>
          {sent ? (
            <button
              type="button"
              className="link"
              onClick={() => {
                setCode('');
                setSent(false);
                setError('');
              }}
            >
              Изменить адрес или запросить код снова
            </button>
          ) : (
            <p className="fine">
              После первого входа администратор проверит вашу заявку. Самостоятельная регистрация закрыта.
            </p>
          )}
          {import.meta.env.VITE_CALENDAR_OPERATOR && (
            <p className="fine">
              Оператор — {import.meta.env.VITE_CALENDAR_OPERATOR}. {import.meta.env.VITE_CALENDAR_CONTACT}
            </p>
          )}
        </form>
      </div>
    </main>
  );
}

function Access({ users, profile, reload }) {
  const [queue, setQueue] = useState([]);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => rpc('pending_members').then(setQueue).catch(reportError), []);
  useEffect(() => {
    load();
  }, [load]);
  async function decide(person, approve) {
    const card = users.find((u) => u.id === person.id);
    if (approve && !card) {
      reportError(new Error('Обновите список участников'));
      return;
    }
    if (
      !confirm(
        (approve ? 'Личность, команда и роль проверены. Предоставить доступ?' : 'Закрыть доступ?') +
          ' ' +
          person.name +
          ' · ' +
          roleLabel(card),
      )
    )
      return;
    setBusy(true);
    try {
      await rpc('decide_access', { p_member: person.id, p_allow: approve });
      await load();
      await reload();
    } catch (e) {
      reportError(e);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel">
      <h2>
        Заявки на доступ{' '}
        <button className="link" onClick={load}>
          Обновить
        </button>
      </h2>
      <p>Подтвердите личность, адрес, команду и права участника по независимому источнику.</p>
      {!queue.length && <p>Нет новых заявок</p>}
      {queue.map((p) => (
        <div className="row" key={p.id}>
          <div>
            <b>{p.name}</b>
            <p>
              {p.email} · {p.team || 'Без команды'} · {roleLabel(users.find((u) => u.id === p.id))}
            </p>
          </div>
          <button className="primary" disabled={busy} onClick={() => decide(p, true)}>
            Подтвердить
          </button>
          <button className="secondary" disabled={busy} onClick={() => decide(p, false)}>
            Отказать
          </button>
        </div>
      ))}
      <h2>Карточки участников</h2>
      {users
        .filter((p) => p.id !== profile.id)
        .map((p) => (
          <div className="row" key={p.id}>
            <div>
              <b>{p.name}</b>
              <p>
                {roleLabel(p)} · {p.id}
              </p>
            </div>
            <button className="secondary" disabled={busy} onClick={() => decide(p, false)}>
              Отозвать доступ
            </button>
          </div>
        ))}
    </section>
  );
}

function Inbox({ notices, reload, go }) {
  async function mark(item) {
    const ids = item ? [item.id] : notices.filter((n) => !n.read_at).map((n) => n.id);
    if (ids.length) {
      const { error } = await client
        .from('notifications')
        .update({ read_at: new Date().toISOString() })
        .in('id', ids);
      if (error) {
        reportError(error);
        return;
      }
    }
    await reload();
    if (item) go(item.type === 'schedule_pending' ? 'team' : 'mine');
  }
  return (
    <section className="panel">
      <h2>
        Уведомления{' '}
        <button className="link" onClick={() => mark()}>
          Прочитать все
        </button>
      </h2>
      {!notices.length && <p>Пока нет уведомлений</p>}
      {notices.map((n) => (
        <button className="row notice" key={n.id} onClick={() => mark(n)}>
          <div>
            <b>
              {!n.read_at ? '● ' : ''}
              {n.title}
            </b>
            <p>{n.body}</p>
          </div>
          <small>{new Date(n.created_at).toLocaleString('ru-RU')}</small>
        </button>
      ))}
    </section>
  );
}

function Workspace({ session }) {
  const [view, setView] = useState({ state: 'loading' });
  const [page, go] = useState('mine');
  const [dark, setDark] = useState(document.documentElement.dataset.theme === 'dark');
  const [version, bump] = useState(0);
  const seq = useRef(0);
  const reload = useCallback(async () => {
    const ticket = ++seq.current;
    try {
      const access = await rpc('my_access');
      if (ticket !== seq.current) return;
      if (access.state !== 'active') {
        clearScheduleSettingsCache();
        setView(access);
        return;
      }
      const all = (table, order) =>
        collectPagedRows((offset, limit) =>
          dbSelect(table, `select=*&order=${order}&offset=${offset}&limit=${limit}`, { strict: true }),
        );
      const [users, settings, notices] = await Promise.all([
        all('profiles', 'id'),
        all('team_schedule_settings', 'lead_id'),
        all('notifications', 'created_at.desc,id.desc'),
      ]);
      if (ticket !== seq.current) return;
      const profile = users.find((p) => p.id === access.id);
      if (!profile) {
        setView({ state: 'closed' });
        return;
      }
      hydrateScheduleSettings(settings);
      setView({ ...access, profile, users, notices, settings });
    } catch (e) {
      if (ticket === seq.current) {
        setView({ state: 'error' });
        reportError(e);
      }
    }
  }, []);
  useEffect(() => {
    reload();
    const interval = setInterval(reload, 30000);
    window.addEventListener('focus', reload);
    return () => {
      seq.current++;
      clearInterval(interval);
      window.removeEventListener('focus', reload);
      clearScheduleSettingsCache();
    };
  }, [reload, session.user.id]);
  const logout = async () => {
    setView({ state: 'closed' });
    seq.current++;
    clearScheduleSettingsCache();
    const { error } = await client.auth.signOut({ scope: 'local' });
    if (error) {
      sessionStorage.removeItem('calendar.session.v1');
      location.reload();
    }
  };
  if (view.state === 'loading')
    return (
      <main className="entry">
        <Spinner />
      </main>
    );
  if (view.state !== 'active')
    return (
      <main className="entry">
        <div className="panel pending">
          <Brand />
          <h1>
            {view.state === 'pending'
              ? 'Заявка на проверке'
              : view.state === 'error'
                ? 'Нет связи с календарём'
                : 'Доступ закрыт'}
          </h1>
          <p>
            {view.state === 'pending'
              ? 'Почта подтверждена. Администратор проверит вашу личность и команду.'
              : 'Проверьте подключение или обратитесь к администратору приглашения.'}
          </p>
          <button className="primary" onClick={reload}>
            Проверить статус
          </button>{' '}
          <button className="secondary" onClick={logout}>
            Выйти
          </button>
        </div>
      </main>
    );
  const { users, profile, notices, settings } = view;
  const mentor = profile.role === 'mentor' && !hasAdminAccess(profile);
  const mine = canReview(profile) || settingsForLead(settings, profile.team_lead_id).schedule_enabled;
  const team = mentor || canReview(profile);
  const unread = notices.filter((n) => !n.read_at).length;
  const tabs = [
    mine && ['mine', 'Мой календарь', CalendarDays],
    team && ['team', 'Команда', UsersRound],
    ['inbox', 'Уведомления' + (unread ? ' · ' + unread : ''), Bell],
    hasAdminAccess(profile) && ['access', 'Доступ', ShieldCheck],
  ].filter(Boolean);
  const tab = tabs.some((t) => t[0] === page) ? page : tabs[0][0];
  const scope = JSON.stringify(
    users.map((u) => [
      u.id,
      u.team_lead_id,
      u.disabled,
      u.role,
      u.verified,
      u.is_admin,
      u.extra_lead_ids,
      u.mentor_id,
    ]),
  );
  return (
    <>
      <header className="top">
        <Brand />
        <div className="account">
          <b>{profile.name}</b>
          <button
            title="Обновить"
            onClick={() => triggerAdminRefresh(reload).then(() => bump((v) => v + 1))}
          >
            <RotateCw />
          </button>
          <button
            title="Сменить тему"
            onClick={() => {
              applyTheme(dark ? 'light' : 'dark');
              setDark(!dark);
            }}
          >
            {dark ? <Sun /> : <Moon />}
          </button>
          <button title="Выйти" aria-label="Выйти" onClick={logout}>
            <LogOut />
          </button>
        </div>
      </header>
      <nav aria-label="Календарь">
        {tabs.map(([id, label, Icon]) => (
          <button
            key={id}
            aria-current={tab === id ? 'page' : undefined}
            onClick={() => {
              go(id);
              reload();
            }}
          >
            <Icon size={17} />
            {label}
          </button>
        ))}
      </nav>
      <main className={'content ' + tab} key={scope + version}>
        {tab === 'mine' && <ScheduleTab profile={profile} />}
        {tab === 'team' && (
          <Suspense fallback={<Spinner />}>
            <ScheduleReviewTab
              profile={profile}
              allUsers={users}
              readOnly={mentor}
              mentorIds={mentor ? users.filter((p) => p.mentor_id === profile.id).map((p) => p.id) : null}
            />
          </Suspense>
        )}
        {tab === 'access' && <Access users={users} profile={profile} reload={reload} />}
        {tab === 'inbox' && <Inbox notices={notices} reload={reload} go={go} />}
      </main>
    </>
  );
}
function App() {
  const [session, setSession] = useState(undefined);
  const [error, setError] = useState('');
  useEffect(() => {
    const { data } = client.auth.onAuthStateChange((_, current) => setSession(current));
    const notify = (e) => setError(e.detail);
    window.addEventListener('calendar:error', notify);
    return () => {
      data.subscription.unsubscribe();
      window.removeEventListener('calendar:error', notify);
    };
  }, []);
  return (
    <>
      {session === undefined ? (
        <Spinner />
      ) : session ? (
        <Workspace session={session} key={session.user.id} />
      ) : (
        <Login />
      )}
      {error && (
        <button className="error" role="alert" onClick={() => setError('')}>
          {error} · Закрыть
        </button>
      )}
    </>
  );
}
createRoot(document.getElementById('root')).render(<App />);
