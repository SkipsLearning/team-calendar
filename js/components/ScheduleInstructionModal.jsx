import { useState } from 'react';
import { Check, Star, X } from 'lucide-react';
import { P } from '../data.js';
import { useDialog } from '../hooks/useDialog.js';

const STEPS = [
    {
        n: "01",
        title: "Откройте раздел графика",
        lede: "Вверху видны показатели за день, ниже — календарь на текущий месяц с пустыми ячейками + для каждой даты.",
        items: [
            <>Проверьте, что в шапке указан <b>правильный месяц</b>. Переключайтесь стрелками ‹ › слева и справа от названия.</>,
            <>Найдите строку <b>со своим именем</b> — заполнять можно только её.</>,
            <>Весь месяц сразу заполняет кнопка <b>«Заполнить по шаблону»</b>: 5/2, 2/2, 3/3 или как в прошлом месяце.</>,
        ],
    },
    {
        n: "02",
        title: "Заполните один день кликом",
        lede: "Нужно отметить только одну дату — нажмите на ячейку «+» в своей строке. Откроется форма «Подать заявку».",
        items: [
            { kind: "ok", text: <>Подходит, если планируете <b>один день</b>: конкретный выходной или отгул.</> },
            { kind: "no", text: <>Не подходит, если нужно отметить <b>сразу много дней</b> с одинаковым режимом — см. шаг 3.</> },
        ],
    },
    {
        n: "03",
        title: "Включите «Мультивыбор»",
        lede: "Нужно отметить несколько дат с одинаковым режимом — переключите тумблер «Мультивыбор» над календарём. Плюсы превратятся в чекбоксы.",
        items: [
            <>Тумблер <b>«Интервал»</b> рядом меняет вид часов на интервалы — он не связан с выбором дней.</>,
        ],
    },
    {
        n: "04",
        title: "Отметьте нужные даты",
        lede: "Поставьте галочки в ячейках тех дней, для которых хотите задать одинаковый режим — рабочий день, выходной или отпуск.",
        items: [
            <>Кликайте по ячейкам — выбранные подсветятся <b>цветом акцента</b>.</>,
            <>Можно выбрать <b>любое сочетание</b> дней — будни, выходные, отдельные числа.</>,
            <>Чтобы снять галочку — кликните по ячейке ещё раз.</>,
        ],
    },
    {
        n: "05",
        title: "Нажмите «Заполнить»",
        lede: "Когда выбран хотя бы один день, справа сверху появятся кнопки «Заполнить (N)» и «Удалить (N)».",
        items: [
            { kind: "ok", text: <><b>«Заполнить (N)»</b> — синяя кнопка справа. Откроет форму, где вы укажете тип дня и время для всех N выбранных дат сразу.</> },
            { kind: "no", text: <><b>«Удалить (N)»</b> — красная кнопка. Очищает уже заполненные дни. Если ничего не заполняли — используйте только «Заполнить».</> },
        ],
    },
    {
        n: "06",
        title: "Выберите тип дня и время",
        lede: "В окне «Подать заявку» выберите один из трёх вариантов. По умолчанию выбран «Рабочий день».",
        items: [
            <><b>Рабочий день</b> — стандартный график. Укажите время начала и конца смены.</>,
            <><b>Выходной</b> — нерабочий день по личным причинам. Согласуйте с руководителем заранее.</>,
            <><b>Отпуск</b> — плановый отпуск. Заявку необходимо согласовать с руководителем заблаговременно.</>,
            <>Для «Рабочего дня» по умолчанию 09:00–21:00. Укажите время начала и конца одним интервалом.</>,
        ],
    },
    {
        n: "07",
        title: "Отправьте заявку",
        lede: "Проверьте все поля и нажмите фиолетовую кнопку «Отправить».",
        items: [
            <><b>Выбрано дней</b> — число должно совпадать с тем, что вы отметили.</>,
            <>Проверьте <b>тип дня и время</b>.</>,
            <>При желании добавьте <b>заметку</b> руководителю — причина отсутствия или особенности смены.</>,
            <>Нажмите <b>«Отправить»</b> — заявка уйдёт на согласование.</>,
        ],
    },
    {
        n: "STAR",
        title: "Дождитесь согласования",
        lede: "Каждый заполненный день — заявка. Руководитель получает уведомление и согласует или отклоняет её прямо в приложении.",
        items: [
            { kind: "ok", text: <>Статус дня виден по точке: <b>жёлтая</b> — ждёт, <b>зелёная</b> — утверждено, <b>красная</b> — отклонено.</> },
            { kind: "ok", text: <>Уточните спорные дни — выходные, отсутствие, нестандартные смены.</> },
            { kind: "no", text: <>Не считайте день утверждённым, пока точка не стала зелёной.</> },
            { kind: "no", text: <>Не меняйте даты в последний момент без предупреждения.</> },
        ],
        warn: true,
    },
];

export function ScheduleInstructionModal({ onClose }) {
    const [idx, setIdx] = useState(0);
    const step = STEPS[idx];
    const isLast = idx === STEPS.length - 1;
    const isFirst = idx === 0;
    const dialog = useDialog(onClose, { label: 'Инструкция по графику' });

    return (
        <div onClick={onClose} style={{
            position: "fixed", inset: 0, background: "rgba(0,0,0,0.7)",
            zIndex: 250, display: "flex", alignItems: "center", justifyContent: "center",
            padding: 16
        }}>
            <div {...dialog} onClick={e => e.stopPropagation()} style={{
                background: P.card, color: P.white,
                borderRadius: 18, width: "100%", maxWidth: 440,
                maxHeight: "90vh", display: "flex", flexDirection: "column",
                animation: "slideUp 0.25s ease",
                border: `1px solid ${P.border}`,
                overflow: "hidden"
            }}>
                <div style={{
                    padding: "16px 20px 12px",
                    borderBottom: `1px solid ${P.border}`,
                    display: "flex", justifyContent: "space-between", alignItems: "center"
                }}>
                    <div>
                        <div style={{
                            fontSize: 10, fontWeight: 800, color: P.accent,
                            letterSpacing: "0.14em", textTransform: "uppercase", marginBottom: 2
                        }}>Пошаговая инструкция</div>
                        <div style={{ fontSize: 15, fontWeight: 800 }}>Как заполнить график на месяц</div>
                    </div>
                    <button aria-label="Закрыть" onClick={onClose} style={{
                        background: "transparent", border: "none", color: P.muted,
                        width: 30, height: 30, borderRadius: 8, cursor: "pointer", fontSize: 20, display:"flex", alignItems:"center", justifyContent:"center"
                    }}><X size={18} strokeWidth={1.75}/></button>
                </div>

                <div style={{ padding: "10px 20px 0", display: "flex", gap: 4 }}>
                    {STEPS.map((_, i) => (
                        <div key={i} style={{
                            flex: 1, height: 3, borderRadius: 2,
                            background: i <= idx ? P.accent : P.border,
                            transition: "background 0.2s"
                        }} />
                    ))}
                </div>

                <div style={{ padding: "16px 20px 8px", overflowY: "auto", flex: 1 }}>
                    <div style={{
                        display: "inline-flex", alignItems: "baseline", gap: 8,
                        padding: "4px 12px", borderRadius: 999,
                        background: P.as, color: P.accent,
                        fontWeight: 800, fontSize: 11, letterSpacing: "0.1em",
                        textTransform: "uppercase", marginBottom: 12
                    }}>
                        <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 12, display:"inline-flex", alignItems:"center" }}>{step.n === "STAR" ? <Star size={14} strokeWidth={1.75}/> : step.n}</span>
                        <span>{idx === STEPS.length - 1 ? "Финал" : "Шаг"}</span>
                    </div>
                    <div style={{ fontSize: 20, fontWeight: 800, lineHeight: 1.2, marginBottom: 10 }}>
                        {step.title}
                    </div>
                    <div style={{ fontSize: 13, color: P.muted, lineHeight: 1.5, marginBottom: 16, fontWeight: 500 }}>
                        {step.lede}
                    </div>

                    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                        {step.items.map((it, i) => {
                            const isObj = it && typeof it === "object" && "kind" in it;
                            const kind = isObj ? it.kind : "num";
                            const text = isObj ? it.text : it;
                            const bg = kind === "ok" ? P.gg : kind === "no" ? "#ef444422" : P.as;
                            const fg = kind === "ok" ? P.green : kind === "no" ? P.red : P.accent;
                            const marker = kind === "ok" ? <Check size={14} strokeWidth={2}/> : kind === "no" ? <X size={14} strokeWidth={2}/> : String(i + 1);
                            return (
                                <div key={i} style={{ display: "grid", gridTemplateColumns: "26px 1fr", gap: 10, alignItems: "start" }}>
                                    <span style={{
                                        width: 22, height: 22, borderRadius: 999,
                                        background: bg, color: fg,
                                        display: "inline-flex", alignItems: "center", justifyContent: "center",
                                        fontWeight: 800, fontSize: 12, marginTop: 2,
                                        fontFamily: kind === "num" ? "'JetBrains Mono', monospace" : "inherit"
                                    }}>{marker}</span>
                                    <div style={{ fontSize: 13, lineHeight: 1.5, color: P.white }}>{text}</div>
                                </div>
                            );
                        })}
                    </div>

                    {step.warn && (
                        <div style={{
                            marginTop: 16,
                            background: "#f59e0b18",
                            border: "1px solid #f59e0b40",
                            borderRadius: 12, padding: "12px 14px",
                            display: "flex", gap: 10, alignItems: "flex-start"
                        }}>
                            <div style={{
                                width: 26, height: 26, borderRadius: 8,
                                background: "#f59e0b", color: "#fff",
                                display: "inline-flex", alignItems: "center", justifyContent: "center",
                                fontWeight: 800, flexShrink: 0
                            }}>!</div>
                            <div style={{ fontSize: 12, lineHeight: 1.5, color: P.white }}>
                                Утверждённую смену можно изменить только через заявку: пока руководитель её не согласует, действует прежняя смена.
                            </div>
                        </div>
                    )}
                </div>

                <div style={{
                    padding: "12px 20px 16px",
                    borderTop: `1px solid ${P.border}`,
                    display: "flex", gap: 10, alignItems: "center", justifyContent: "space-between"
                }}>
                    <button
                        onClick={() => setIdx(i => Math.max(0, i - 1))}
                        disabled={isFirst}
                        style={{
                            padding: "10px 16px", borderRadius: 10,
                            background: "transparent",
                            border: `1px solid ${P.border}`, color: isFirst ? P.muted : P.white,
                            fontSize: 13, fontWeight: 700,
                            cursor: isFirst ? "default" : "pointer",
                            opacity: isFirst ? 0.4 : 1
                        }}>← Назад</button>
                    <div style={{ fontSize: 11, color: P.muted, fontWeight: 700 }}>{idx + 1} / {STEPS.length}</div>
                    <button
                        onClick={() => isLast ? onClose() : setIdx(i => i + 1)}
                        style={{
                            padding: "10px 16px", borderRadius: 10,
                            background: P.accent, color: P.onAccent,
                            border: "none", fontSize: 13, fontWeight: 800, cursor: "pointer"
                        }}>{isLast ? "Готово" : "Далее →"}</button>
                </div>
            </div>
        </div>
    );
}
