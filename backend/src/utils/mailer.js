import nodemailer from 'nodemailer';

let cachedTransport = null;
let cachedTransportKey = '';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getFrontendUrl() {
  return (process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/$/, '');
}

export function getMailProviderStatus() {
  if (process.env.RESEND_API_KEY) {
    return { configured: true, provider: 'resend' };
  }
  if (process.env.SMTP_USER && process.env.SMTP_PASS) {
    return { configured: true, provider: 'smtp' };
  }
  return { configured: false, provider: 'none' };
}

function getSmtpTransport() {
  const host = process.env.SMTP_HOST || 'smtp.gmail.com';
  const port = Number(process.env.SMTP_PORT || 465);
  const user = process.env.SMTP_USER || '';
  const pass = process.env.SMTP_PASS || '';
  const key = `${host}:${port}:${user}`;
  if (cachedTransport && cachedTransportKey === key) return cachedTransport;
  cachedTransport = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });
  cachedTransportKey = key;
  return cachedTransport;
}

function wrapTemplate({ eyebrow, title, bodyHtml, ctaLabel, ctaUrl, footer }) {
  const safeEyebrow = escapeHtml(eyebrow);
  const safeTitle = escapeHtml(title);
  const safeFooter = escapeHtml(footer || 'Sent by Tusk · Project & client delivery workspace');
  const buttonHtml = ctaUrl
    ? `<div style="margin:24px 0 8px;">
         <a href="${escapeHtml(ctaUrl)}" style="display:inline-block;background:#1d4ed8;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;padding:11px 20px;border-radius:999px;">
           ${escapeHtml(ctaLabel || 'Open in Tusk')}
         </a>
       </div>`
    : '';

  return `<!doctype html>
<html>
  <body style="margin:0;padding:24px;background:#f4f6fb;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
    <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;">
      <div style="background:linear-gradient(135deg,#0f1c36 0%,#1d4ed8 100%);padding:22px 24px;color:#ffffff;">
        <div style="font-size:11px;letter-spacing:0.08em;text-transform:uppercase;opacity:0.8;font-weight:600;">${safeEyebrow}</div>
        <h1 style="margin:6px 0 0;font-size:20px;line-height:1.3;font-weight:700;color:#ffffff;">${safeTitle}</h1>
      </div>
      <div style="padding:22px 24px;font-size:14px;line-height:1.6;color:#334155;">
        ${bodyHtml}
        ${buttonHtml}
      </div>
      <div style="padding:14px 24px;border-top:1px solid #eef2f7;font-size:12px;color:#64748b;background:#fafbfe;">
        ${safeFooter}
      </div>
    </div>
  </body>
</html>`;
}

export async function sendEmail({ to, subject, html, text, throwOnError = false }) {
  const recipient = String(to || '').trim();
  if (!recipient || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
    return { sent: false, skipped: true, reason: 'invalid_recipient' };
  }

  const from = process.env.EMAIL_FROM || (process.env.SMTP_USER ? `Tusk <${process.env.SMTP_USER}>` : 'Tusk <onboarding@resend.dev>');

  try {
    if (process.env.RESEND_API_KEY) {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ from, to: [recipient], subject, html, text }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || `Resend failed (${res.status})`);
      }
      return { sent: true, provider: 'resend' };
    }

    if (process.env.SMTP_USER && process.env.SMTP_PASS) {
      const transport = getSmtpTransport();
      await transport.sendMail({ from, to: recipient, subject, html, text });
      return { sent: true, provider: 'smtp' };
    }

    console.info(`[mail:preview] To: ${recipient} | Subject: ${subject}`);
    return { sent: false, preview: true, provider: 'none' };
  } catch (err) {
    console.warn(`[mail:error] Failed sending "${subject}" to ${recipient}:`, err.message);
    if (throwOnError) throw err;
    return { sent: false, error: err.message };
  }
}

export async function sendCustomEmail({ provider = 'Resend', apiKey = '', from = '', to, subject, html, text }) {
  const recipient = String(to || '').trim();
  if (!recipient || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
    return { sent: false, skipped: true, reason: 'invalid_recipient' };
  }
  const cleanKey = String(apiKey || '').trim();
  if (!cleanKey) {
    return sendEmail({ to: recipient, subject, html, text });
  }
  const sender = String(from || '').trim() || process.env.EMAIL_FROM || 'Tusk <onboarding@resend.dev>';
  const kind = String(provider || 'Resend').toLowerCase();

  if (kind.includes('resend')) {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${cleanKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: sender, to: [recipient], subject, html, text }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `Resend failed (${res.status})`);
    }
    return { sent: true, provider: 'resend-custom' };
  }

  if (kind.includes('sendgrid')) {
    const res = await fetch('https://api.sendgrid.com/v3/mail/send', {
      method: 'POST',
      headers: { Authorization: `Bearer ${cleanKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        personalizations: [{ to: [{ email: recipient }] }],
        from: { email: sender.replace(/^.*<([^>]+)>$/, '$1') },
        subject,
        content: [
          { type: 'text/plain', value: text || '' },
          { type: 'text/html', value: html || text || '' },
        ],
      }),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new Error(`SendGrid failed (${res.status}): ${body.slice(0, 120)}`);
    }
    return { sent: true, provider: 'sendgrid-custom' };
  }

  if (kind.includes('postmark')) {
    const res = await fetch('https://api.postmarkapp.com/email', {
      method: 'POST',
      headers: { 'X-Postmark-Server-Token': cleanKey, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        From: sender,
        To: recipient,
        Subject: subject,
        HtmlBody: html || text || '',
        TextBody: text || '',
      }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.Message || `Postmark failed (${res.status})`);
    }
    return { sent: true, provider: 'postmark-custom' };
  }

  // Custom SMTP: apiKey may be a full smtp:// URL or password when from is user email
  const transport = cleanKey.startsWith('smtp')
    ? nodemailer.createTransport(cleanKey)
    : nodemailer.createTransport({
        host: process.env.SMTP_HOST || 'smtp.gmail.com',
        port: Number(process.env.SMTP_PORT || 465),
        secure: Number(process.env.SMTP_PORT || 465) === 465,
        auth: { user: sender.replace(/^.*<([^>]+)>$/, '$1'), pass: cleanKey },
      });
  await transport.sendMail({ from: sender, to: recipient, subject, html, text });
  return { sent: true, provider: 'smtp-custom' };
}

export function buildPortalUrl(project) {
  if (!project?.shareEnabled || !project?.shareToken) return '';
  return `${getFrontendUrl()}/client/${project.shareToken}`;
}

export function buildProjectUrl(project) {
  const id = project?._id?.toString?.() || project?.id || '';
  return id ? `${getFrontendUrl()}/projects/${id}` : getFrontendUrl();
}

export function notifyClientUpdate({ to, clientName, project, update }) {
  if (!to) return;
  const completedItems = Array.isArray(update.completed) ? update.completed.filter(Boolean).slice(0, 6) : [];
  const listHtml = completedItems.length
    ? `<p style="margin:14px 0 6px;font-weight:600;color:#0f172a;">Completed:</p>
       <ul style="margin:0;padding-left:18px;">${completedItems.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>`
    : '';
  const bodyHtml = `
    <p style="margin:0 0 10px;">Hi ${escapeHtml(clientName || 'there')},</p>
    <p style="margin:0 0 12px;">A new progress update was published for <strong>${escapeHtml(project.name)}</strong>:</p>
    <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:12px 14px;">
      <div style="font-weight:700;color:#0f172a;margin-bottom:4px;">${escapeHtml(update.title)}</div>
      ${update.summary ? `<p style="margin:0;color:#475569;">${escapeHtml(update.summary)}</p>` : ''}
    </div>
    ${listHtml}`;

  void sendEmail({
    to,
    subject: `[${project.name}] New update: ${update.title}`,
    html: wrapTemplate({
      eyebrow: `${project.name} · Progress update`,
      title: update.title,
      bodyHtml,
      ctaLabel: 'View project portal',
      ctaUrl: buildPortalUrl(project),
    }),
    text: `${project.name} — ${update.title}\n\n${update.summary || ''}\n${buildPortalUrl(project)}`,
  });
}

export function notifyClientMilestone({ to, clientName, project, milestoneLabel, progress }) {
  if (!to) return;
  const bodyHtml = `
    <p style="margin:0 0 10px;">Hi ${escapeHtml(clientName || 'there')},</p>
    <p style="margin:0 0 12px;">The milestone <strong>${escapeHtml(milestoneLabel)}</strong> on <strong>${escapeHtml(project.name)}</strong> has been marked complete.</p>
    <p style="margin:0;font-weight:600;color:#1d4ed8;">Overall project progress: ${progress}%</p>`;

  void sendEmail({
    to,
    subject: `[${project.name}] Milestone completed: ${milestoneLabel}`,
    html: wrapTemplate({
      eyebrow: `${project.name} · Milestone`,
      title: `Completed: ${milestoneLabel}`,
      bodyHtml,
      ctaLabel: 'View progress',
      ctaUrl: buildPortalUrl(project),
    }),
    text: `${project.name} — Milestone completed: ${milestoneLabel} (${progress}% overall).\n${buildPortalUrl(project)}`,
  });
}

export function notifyNewMessage({ to, recipientName, senderName, senderRole, project, text }) {
  if (!to) return;
  const isForDev = senderRole === 'client';
  const actionUrl = isForDev ? buildProjectUrl(project) : buildPortalUrl(project);
  const bodyHtml = `
    <p style="margin:0 0 10px;">Hi ${escapeHtml(recipientName || 'there')},</p>
    <p style="margin:0 0 12px;"><strong>${escapeHtml(senderName)}</strong> left a new message on <strong>${escapeHtml(project.name)}</strong>:</p>
    <blockquote style="margin:0;padding:12px 14px;background:#f8fafc;border-left:3px solid #1d4ed8;border-radius:6px;color:#0f172a;">
      ${escapeHtml(text)}
    </blockquote>`;

  void sendEmail({
    to,
    subject: `[${project.name}] New message from ${senderName}`,
    html: wrapTemplate({
      eyebrow: `${project.name} · New message`,
      title: `Message from ${senderName}`,
      bodyHtml,
      ctaLabel: isForDev ? 'Reply in Tusk' : 'Open client portal',
      ctaUrl: actionUrl,
    }),
    text: `${senderName} on ${project.name}:\n\n"${text}"\n\n${actionUrl}`,
  });
}

export async function sendTestNotificationEmail({ to, name }) {
  const bodyHtml = `
    <p style="margin:0 0 10px;">Hi ${escapeHtml(name || 'there')},</p>
    <p style="margin:0;">Your Tusk email notifications are working! Developers will be emailed when clients send messages, and clients will be notified when you publish updates, complete milestones, or send messages.</p>`;

  return sendEmail({
    to,
    subject: 'Tusk · Email notifications are connected',
    html: wrapTemplate({
      eyebrow: 'Tusk · Notification test',
      title: 'Email notifications are live',
      bodyHtml,
      ctaLabel: 'Open Tusk',
      ctaUrl: getFrontendUrl(),
    }),
    text: `Hi ${name || 'there'}, your Tusk email notifications are working!`,
    throwOnError: true,
  });
}

export function notifyProjectInvite({ to, recipientName, inviterName, project }) {
  if (!to) return;
  const projectUrl = buildProjectUrl(project);
  const bodyHtml = `
    <p style="margin:0 0 10px;">Hi ${escapeHtml(recipientName || 'there')},</p>
    <p style="margin:0 0 12px;"><strong>${escapeHtml(inviterName || 'A developer')}</strong> invited you to collaborate on <strong>${escapeHtml(project.name)}</strong> in Tusk.</p>
    <p style="margin:0;color:#475569;">You can now view milestones, manage tasks, publish updates, and chat with the client on this project.</p>`;

  void sendEmail({
    to,
    subject: `You were invited to collaborate on ${project.name}`,
    html: wrapTemplate({
      eyebrow: 'Tusk · Team collaboration',
      title: `Invited to ${project.name}`,
      bodyHtml,
      ctaLabel: 'Open project',
      ctaUrl: projectUrl,
    }),
    text: `${inviterName || 'A developer'} invited you to collaborate on ${project.name} in Tusk.\n${projectUrl}`,
  });
}

export function notifyDevClientTasks({ to, recipientName, clientName, project, milestoneLabel, titles = [] }) {
  if (!to) return;
  const list = Array.isArray(titles) ? titles.filter(Boolean).slice(0, 10) : [];
  if (!list.length) return;
  const count = list.length;
  const projectUrl = `${buildProjectUrl(project)}?tab=tasks`;
  const who = clientName || project.clientName || 'Your client';
  const phaseNote = milestoneLabel ? ` under <strong>${escapeHtml(milestoneLabel)}</strong>` : '';
  const itemsHtml = `<ul style="margin:8px 0 0;padding-left:18px;">${list.map((t) => `<li>${escapeHtml(t)}</li>`).join('')}</ul>`;
  const bodyHtml = `
    <p style="margin:0 0 10px;">Hi ${escapeHtml(recipientName || 'there')},</p>
    <p style="margin:0 0 10px;"><strong>${escapeHtml(who)}</strong> added ${count} new task${count === 1 ? '' : 's'} on <strong>${escapeHtml(project.name)}</strong>${phaseNote}:</p>
    <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:10px 14px;">
      ${itemsHtml}
    </div>`;

  void sendEmail({
    to,
    subject: `[${project.name}] ${who} added ${count} new task${count === 1 ? '' : 's'}`,
    html: wrapTemplate({
      eyebrow: `${project.name} · Client tasks`,
      title: `${count} new task${count === 1 ? '' : 's'} from ${who}`,
      bodyHtml,
      ctaLabel: 'View tasks in Tusk',
      ctaUrl: projectUrl,
    }),
    text: `${who} added ${count} new task${count === 1 ? '' : 's'} on ${project.name}${milestoneLabel ? ` (${milestoneLabel})` : ''}:\n- ${list.join('\n- ')}\n\n${projectUrl}`,
  });
}

export function notifyDevWatchdog({ to, recipientName, project, title, summary, items = [], ctaLabel = 'Open project', ctaUrl = '' }) {
  if (!to) return;
  const list = Array.isArray(items) ? items.filter(Boolean).slice(0, 8) : [];
  const itemsHtml = list.length
    ? `<ul style="margin:10px 0 0;padding-left:18px;">${list.map((i) => `<li>${escapeHtml(i)}</li>`).join('')}</ul>`
    : '';
  const bodyHtml = `
    <p style="margin:0 0 10px;">Hi ${escapeHtml(recipientName || 'there')},</p>
    <p style="margin:0 0 10px;">${escapeHtml(summary)}</p>
    ${itemsHtml ? `<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:10px 14px;">${itemsHtml}</div>` : ''}`;

  const url = ctaUrl || buildProjectUrl(project);
  void sendEmail({
    to,
    subject: `[${project.name}] ${title}`,
    html: wrapTemplate({
      eyebrow: `${project.name} · Autopilot Watchdog`,
      title,
      bodyHtml,
      ctaLabel,
      ctaUrl: url,
    }),
    text: `${project.name} — ${title}\n\n${summary}${list.length ? `\n- ${list.join('\n- ')}` : ''}\n\n${url}`,
  });
}
