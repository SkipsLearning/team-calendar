const labels = {
  admin: 'Администратор',
  team_lead: 'Руководитель команды',
  srkp: 'Руководитель нескольких команд',
  mentor: 'Наставник',
  agent: 'Участник',
  outsource: 'Внешний участник',
};
export function roleLabel(person) {
  const base = labels[person?.role] || 'Права не определены';
  return person?.is_admin && person.role !== 'admin' ? base + ' + администратор' : base;
}

export const hasAdminAccess = (p) => !!p && (p.role === 'admin' || p.is_admin);
