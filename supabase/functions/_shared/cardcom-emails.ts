// Mail around a Cardcom subscription: the purchase confirmation (which also
// records the terms in writing) and the notices before the promo price ends.

import { esc, firstName, type RenderedEmail } from './lifecycle-templates.ts';
import type { NoticeKind, Plan } from './cardcom.ts';

export const CANCEL_EMAIL = 'almaanabella83@gmail.com';
const WHATSAPP = 'https://wa.me/972544503225';

const ils = (n: number) => `${n.toLocaleString('es-AR', { minimumFractionDigits: n % 1 ? 2 : 0 })} ₪`;

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
/** "13 de junio de 2027", in Israel time. */
export function longDate(d: Date): string {
  const [y, m, day] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(d).split('-').map(Number);
  return `${day} de ${MONTHS[m - 1]} de ${y}`;
}

const P = 'margin:0 0 14px;font-size:16px;line-height:1.65;color:#3D2E26';

function render(subject: string, hello: string, lines: string[], terms: string[], cta: { label: string; url: string }): RenderedEmail {
  const html = `<!doctype html>
<html lang="es" dir="ltr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(subject)}</title></head>
<body style="margin:0;background:#FBF4DE;font-family:system-ui,-apple-system,Segoe UI,Arial,sans-serif">
  <div style="max-width:560px;margin:0 auto;padding:24px">
    <div style="background:#C4582A;color:#FBF4DE;padding:18px 22px;border-radius:16px 16px 0 0;font-weight:800;font-size:17px">Hebreo y Adaptación</div>
    <div style="background:#fff;padding:26px 24px;border-radius:0 0 16px 16px">
      <p style="${P};font-size:20px;font-weight:700">${esc(hello)}</p>
      ${lines.map((l) => `<p style="${P}">${esc(l)}</p>`).join('\n      ')}
      <a href="${esc(cta.url)}" style="display:inline-block;margin:4px 0 22px;background:#C4582A;color:#fff;font-weight:800;font-size:16px;padding:14px 26px;border-radius:12px;text-decoration:none">${esc(cta.label)}</a>
      <div style="background:#FBF4DE;border-radius:12px;padding:16px 18px">
        <p style="margin:0 0 8px;font-size:15px;font-weight:700;color:#3D2E26">Tu suscripción</p>
        <ul style="margin:0;padding-left:20px;font-size:15px;line-height:1.7;color:#3D2E26">${terms.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
      </div>
      <p style="${P};margin-top:18px">¿Dudas o quieres cancelar? Escribe a <a href="mailto:${CANCEL_EMAIL}" style="color:#A14823">${CANCEL_EMAIL}</a> o por <a href="${WHATSAPP}" style="color:#A14823">WhatsApp</a>.</p>
      <p style="${P};margin-bottom:0"><strong>Romina Glatstein</strong></p>
    </div>
  </div>
</body></html>`;
  const text = [hello, '', ...lines.flatMap((l) => [l, '']), `${cta.label}: ${cta.url}`, '', 'Tu suscripción:', ...terms.map((t) => `- ${t}`), '',
    `¿Dudas o quieres cancelar? Escribe a ${CANCEL_EMAIL} o por WhatsApp: ${WHATSAPP}`, '', 'Romina Glatstein'].join('\n');
  return { subject, html, text };
}

const greet = (fullName: string | null) => { const n = firstName(fullName); return n ? `¡Hola, ${n}!` : '¡Hola!'; };

export function purchaseEmail(i: {
  fullName: string | null; plan: Plan; isNewUser: boolean; portalEmail: string; promoEndsAt: Date | null; siteUrl: string;
}): RenderedEmail {
  const terms = i.plan.kind === 'semester' && i.promoEndsAt
    ? [
      `Primeros 6 meses: ${ils(i.plan.charged)} en 6 cuotas de ${ils(i.plan.charged / 6)}.`,
      `Desde el ${longDate(i.promoEndsAt)}: ${ils(i.plan.monthlyAfter)} por mes, con la misma tarjeta, hasta que canceles.`,
      'Te avisaremos por email antes de que cambie el precio.',
      'Puedes cancelar cuando quieras.',
    ]
    : i.plan.monthlyAfter !== i.plan.charged
    ? [
      `Primer mes: ${ils(i.plan.charged)}.`,
      `${i.promoEndsAt ? `Desde el ${longDate(i.promoEndsAt)}` : 'Desde el segundo mes'}: ${ils(i.plan.monthlyAfter)} por mes, con la misma tarjeta, hasta que canceles.`,
      'Te avisaremos por email 3 días antes de que cambie el precio.',
      'Puedes cancelar cuando quieras.',
    ]
    : [
      `${ils(i.plan.charged)} por mes. Se renueva cada mes en la misma fecha, con la misma tarjeta.`,
      'Puedes cancelar cuando quieras.',
    ];
  const access = i.isNewUser
    ? `En otro email te enviamos el enlace para crear tu contraseña. Vence a las 24 horas. Tu usuario es ${i.portalEmail}. Si no lo ves, revisa spam.`
    : `Tu acceso está activo. Entra con tu usuario de siempre: ${i.portalEmail}.`;
  return render('Recibimos tu pago: ya eres parte de la Comunidad VIP', greet(i.fullName),
    ['Gracias por sumarte a la Comunidad VIP. 💛', access], terms, { label: 'Entrar al portal', url: `${i.siteUrl}/login` });
}

export function priceNoticeEmail(kind: NoticeKind, i: { fullName: string | null; promoEndsAt: Date; monthlyAfter: number; siteUrl: string }): RenderedEmail {
  const date = longDate(i.promoEndsAt);
  if (kind === 'renewal_3d') {
    return render(`En 3 días tu suscripción continúa a ${ils(i.monthlyAfter)} por mes`, greet(i.fullName),
      [
        `Como te prometimos, te avisamos antes: el ${date} termina tu primer mes en la Comunidad VIP con precio especial.`,
        `Si quieres seguir, no tienes que hacer nada: desde ese día tu suscripción continúa a ${ils(i.monthlyAfter)} por mes, con la misma tarjeta.`,
        'Si prefieres no continuar, escríbenos antes de esa fecha y no se te cobrará nada más.',
      ],
      [`Próximo cobro: ${date}.`, `Precio desde esa fecha: ${ils(i.monthlyAfter)} por mes.`, 'Puedes cancelar en cualquier momento.'],
      { label: 'Entrar al portal', url: `${i.siteUrl}/login` });
  }
  return render(`Tu precio promocional termina el ${date}`, greet(i.fullName),
    [
      `El ${date} terminan tus 6 meses con precio promocional.`,
      `Si quieres seguir, no tienes que hacer nada: desde ese día tu suscripción continúa a ${ils(i.monthlyAfter)} por mes, con la misma tarjeta.`,
      'Si prefieres no continuar, escríbenos antes de esa fecha y no se te cobrará nada más.',
    ],
    [`Fin del precio promocional: ${date}.`, `Precio desde esa fecha: ${ils(i.monthlyAfter)} por mes.`, 'Puedes cancelar en cualquier momento, también después de esa fecha.'],
    { label: 'Entrar al portal', url: `${i.siteUrl}/login` });
}

export function paymentFailedEmail(i: { fullName: string | null; accessUntil: Date }): RenderedEmail {
  const date = longDate(i.accessUntil);
  return render('No pudimos cobrar tu suscripción', greet(i.fullName),
    [
      'Tu banco no aprobó el cobro de este mes de la Comunidad VIP.',
      `Tu acceso sigue abierto hasta el ${date}. Volveremos a intentar el cobro con la misma tarjeta.`,
      'Si cambiaste de tarjeta o quieres pagar de otra forma, escríbenos y lo resolvemos juntos.',
    ],
    [`Acceso abierto hasta el ${date}.`, 'Cuando el pago se apruebe, sigues sin interrupciones.'],
    { label: 'Escribir por WhatsApp', url: WHATSAPP });
}
