const OUTSOURCE = "outsource";

export const isOutsource = (role) => role === OUTSOURCE;

export const canReview = (p) => Boolean(p && (p.is_admin || p.role === "admin" || p.role === "team_lead" || p.role === "srkp"));
