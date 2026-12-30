export const PII_INPUT_HINT = 'Не указывайте ФИО, телефоны, номера карт клиентов и закрытые рабочие данные';

const REASON_LABELS = {
    card: 'номер карты',
    phone: 'телефон',
    passport: 'паспорт',
    account: 'банковский счёт',
};

const ACCOUNT_PREFIX_RE = /^(?:407|408|423|426|301|302|303)\d{17}$/;
const ACCOUNT_CANDIDATE_RE = /(?<!\d)(?:\d[\s-]?){19}\d(?!\d)/g;
const CARD_CANDIDATE_RE = /(?<!\d)(?:\d[\s-]?){12,18}\d(?!\d)/g;
const PHONE_RE = /(?<![\d.,+])(?:\+7|8)[\s-]?(?:\([3489]\d{2}\)|[3489]\d{2})[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}(?!\d)/;
const PASSPORT_CTX_BEFORE_RE = /(?:паспорт\p{L}*|сери[яию]|выдан)\s*[:№#-]?\s*(?:рф\s*)?\d{2}[\s-]?\d{2}[\s,№#-]{0,4}\d{6}(?!\d)/iu;
const PASSPORT_CTX_AFTER_RE = /(?<!\d)\d{2}[\s-]?\d{2}[\s№#-]+\d{6}(?!\d)[^\n]{0,30}(?:паспорт\p{L}*|выдан)/iu;
const PASSPORT_NUM_SIGN_RE = /(?<!\d)\d{2}\s?\d{2}\s*№\s*\d{6}(?!\d)/;
const PASSPORT_STRICT_RE = /(?<!\d)\d{2}\s\d{2}\s\d{6}(?!\d)/;

function luhnCheck(digits) {
    let sum = 0;
    let shouldDouble = false;
    for (let i = digits.length - 1; i >= 0; i--) {
        let d = digits.charCodeAt(i) - 48;
        if (d < 0 || d > 9) return false;
        if (shouldDouble) {
            d *= 2;
            if (d > 9) d -= 9;
        }
        sum += d;
        shouldDouble = !shouldDouble;
    }
    return sum % 10 === 0;
}

function stripSep(raw) {
    return raw.replace(/[\s-]+/g, '');
}

export function checkPii(text) {
    const s = String(text || '');
    if (!s) return { ok: true, reasons: [] };

    const reasons = [];
    const accountSpans = [];

    ACCOUNT_CANDIDATE_RE.lastIndex = 0;
    let m;
    while ((m = ACCOUNT_CANDIDATE_RE.exec(s)) !== null) {
        const digits = stripSep(m[0]);
        if (digits.length === 20 && ACCOUNT_PREFIX_RE.test(digits)) {
            accountSpans.push([m.index, m.index + m[0].length]);
            if (!reasons.includes('account')) reasons.push('account');
        }
    }

    CARD_CANDIDATE_RE.lastIndex = 0;
    while ((m = CARD_CANDIDATE_RE.exec(s)) !== null) {
        const start = m.index;
        const end = start + m[0].length;
        const inAccount = accountSpans.some(([a, b]) => start >= a && end <= b);
        if (inAccount) continue;
        const digits = stripSep(m[0]);
        if (digits.length < 13 || digits.length > 19) continue;
        if (/^(.)\1+$/.test(digits)) continue;
        if (luhnCheck(digits)) {
            reasons.push('card');
            break;
        }
    }

    if (PHONE_RE.test(s)) {
        reasons.push('phone');
    }

    if (
        PASSPORT_CTX_BEFORE_RE.test(s) ||
        PASSPORT_CTX_AFTER_RE.test(s) ||
        PASSPORT_NUM_SIGN_RE.test(s) ||
        PASSPORT_STRICT_RE.test(s)
    ) {
        reasons.push('passport');
    }

    return { ok: reasons.length === 0, reasons };
}

export function checkTablePii(grid) {
    const rows = grid?.rows;
    if (!Array.isArray(rows) || rows.length === 0) return { ok: true, reasons: [] };

    const reasonSet = new Set();
    for (const row of rows) {
        if (!Array.isArray(row)) continue;
        for (const cell of row) {
            const cellRes = checkPii(cell?.t || '');
            for (const r of cellRes.reasons) reasonSet.add(r);
        }
        const joined = row.map((c) => c?.t || '').join(' ');
        const rowRes = checkPii(joined);
        for (const r of rowRes.reasons) reasonSet.add(r);
    }

    const reasons = [...reasonSet];
    return { ok: reasons.length === 0, reasons };
}

export function formatPiiError(reasons) {
    const list = Array.isArray(reasons) ? reasons : [];
    const labels = [...new Set(list.map((r) => REASON_LABELS[r]).filter(Boolean))];
    if (labels.length === 0) {
        return 'Обнаружены потенциально чувствительные данные. Удалите их перед отправкой.';
    }
    return `Обнаружены данные, похожие на ${labels.join(', ')}. Удалите их перед отправкой.`;
}
