export const MY_TEAMS = '__my_teams__';

export const myLeadIds = (p) => {
    if (!p) return [];
    if (p.role === 'team_lead') return [p.id];
    if (p.role === 'srkp') {
        return [p.team_lead_id, ...(p.extra_lead_ids || [])].filter(Boolean);
    }
    return [];
};

export const primaryLeadId = (p) => myLeadIds(p)[0] || '';
