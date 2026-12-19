/**
 * 📧 Automated Email Notification Service (Render & Cloud Compatible via HTTPS REST API)
 * Multi-Account Load Balancer & High-Availability Failover System (Brevo Node 1 & Node 2 + Resend Fallback)
 * 
 * Features:
 *  1. 📢 New Task Posted Notification
 *  2. ✅ Task Verification / Approval Notification
 *  3. ⚠️ Task Rejection / Action Required Notification
 *  4. ⏰ Incomplete Task Approaching Deadline Alert (2 Hours Remaining)
 *  5. 🔐 Password Reset OTP Verification
 */

import nodemailer from 'nodemailer';
import { pool } from '../db.js';

const COLLEGE_LOGO_URL = 'https://raw.githubusercontent.com/Tharun4743/IT_taskmanager/main/public/logo.png';

function escapeHtml(value?: string | null): string {
  if (!value) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function parseDeadlineValue(deadline?: string | Date | null): Date | null {
  if (!deadline) return null;
  if (deadline instanceof Date) return isNaN(deadline.getTime()) ? null : deadline;
  const str = String(deadline).trim();
  if (!str) return null;
  const parsed = /(Z|[+-]\d{2}(?::?\d{2})?)$/i.test(str)
    ? new Date(str)
    : new Date(`${str.replace(' ', 'T')}+05:30`);
  return isNaN(parsed.getTime()) ? null : parsed;
}

function formatDeadlineIST(deadline?: string | Date | null, fallback = 'No strict deadline specified'): string {
  const parsed = parseDeadlineValue(deadline);
  if (!parsed) return fallback;
  return parsed.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata'
  });
}

export function getCanonicalPortalUrl(portalUrl?: string): string {
  const canonicalProductionUrl = 'https://it-taskmanager.vercel.app';
  let url = portalUrl || process.env.APP_URL || process.env.PUBLIC_PORTAL_URL || canonicalProductionUrl;

  // Strictly block any localhost, loopback, or non-production urls in outbound student emails
  if (
    !url ||
    typeof url !== 'string' ||
    url.includes('localhost') ||
    url.includes('127.0.0.1') ||
    url.includes('0.0.0.0') ||
    url.includes('onrender.com') ||
    !url.startsWith('http')
  ) {
    url = canonicalProductionUrl;
  }
  return url.replace(/\/$/, '');
}

function getTelegramCommunityBoxHtml(): string {
  return `
        <!-- Telegram Community & Alerts Connect Box -->
        <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="background: linear-gradient(135deg, #f0f9ff 0%, #e0f2fe 100%); border: 1px solid #7dd3fc; border-radius: 12px; margin: 28px 0 16px 0; overflow: hidden; box-shadow: 0 2px 8px rgba(2, 132, 199, 0.08);">
          <tr>
            <td style="padding: 18px 20px;">
              <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%">
                <tr>
                  <td style="vertical-align: top; width: 44px; padding-right: 14px;">
                    <img src="https://upload.wikimedia.org/wikipedia/commons/8/82/Telegram_logo.svg" alt="Telegram" width="42" height="42" style="display: block; width: 42px; height: 42px; border-radius: 50%; box-shadow: 0 2px 6px rgba(0,0,0,0.15);" />
                  </td>
                  <td style="vertical-align: middle;">
                    <p style="margin: 0 0 4px 0; font-size: 13px; font-weight: 800; color: #0369a1; text-transform: uppercase; letter-spacing: 0.05em;">
                      ⚡ Telegram Alerts Bot & Department Community
                    </p>
                    <p style="margin: 0 0 12px 0; font-size: 12.5px; color: #334155; line-height: 1.45;">
                      Stay updated with instant deadline alerts, daily coding leaderboards & official department briefs.
                    </p>
                    <div>
                      <a href="https://t.me/IT_TaskManager_Alerts_bot" style="display: inline-block; background: linear-gradient(135deg, #0284c7 0%, #0369a1 100%); color: #ffffff; text-decoration: none; font-size: 11.5px; font-weight: 700; padding: 8px 16px; border-radius: 6px; margin-right: 8px; margin-bottom: 6px; box-shadow: 0 2px 4px rgba(2, 132, 199, 0.25);">
                        🤖 Open Telegram Bot
                      </a>
                      <a href="https://t.me/it_taskmanager" style="display: inline-block; background: linear-gradient(135deg, #0f766e 0%, #047857 100%); color: #ffffff; text-decoration: none; font-size: 11.5px; font-weight: 700; padding: 8px 16px; border-radius: 6px; margin-bottom: 6px; box-shadow: 0 2px 4px rgba(4, 120, 87, 0.25);">
                        👥 Join Department Group
                      </a>
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
  `;
}


interface BrevoAccountNode {
  nodeId: string;
  apiKey: string;
  senderEmail: string;
  senderName: string;
}

let roundRobinIndex = 0;
let smtpTransporter: nodemailer.Transporter | null = null;

function getSmtpTransporter(): nodemailer.Transporter | null {
  if (smtpTransporter) return smtpTransporter;

  const host = process.env.BREVO_SMTP_HOST || process.env.SMTP_HOST;
  const port = (process.env.BREVO_SMTP_PORT || process.env.SMTP_PORT) ? parseInt((process.env.BREVO_SMTP_PORT || process.env.SMTP_PORT)!, 10) : 587;
  const user = process.env.BREVO_SMTP_USER || process.env.SMTP_USER || process.env.EMAIL_USER || process.env.GMAIL_USER;
  const pass = process.env.BREVO_SMTP_PASS || process.env.SMTP_PASS || process.env.EMAIL_PASS || process.env.GMAIL_APP_PASSWORD || process.env.EMAIL_PASSWORD;

  if (host && user && pass) {
    smtpTransporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass }
    });
    return smtpTransporter;
  }

  // Gmail direct service shortcut
  if (user && pass && (user.includes('@gmail.com') || process.env.GMAIL_USER)) {
    smtpTransporter = nodemailer.createTransport({
      service: 'gmail',
      auth: { user, pass }
    });
    return smtpTransporter;
  }

  return null;
}

interface NodeHealthState {
  status: 'HEALTHY' | 'QUOTA_EXHAUSTED' | 'RATE_LIMITED' | 'AUTH_ERROR';
  exhaustedUntil: number;
  failureCount: number;
  lastError: string;
}

const nodeHealthMap = new Map<string, NodeHealthState>();

function isNodeAvailable(nodeId: string): boolean {
  const health = nodeHealthMap.get(nodeId);
  if (!health) return true;
  if (health.status === 'HEALTHY') return true;
  // If cooldown period has elapsed, allow retry
  if (Date.now() >= health.exhaustedUntil) {
    nodeHealthMap.delete(nodeId);
    return true;
  }
  return false;
}

function markNodeExhausted(nodeId: string, errorMsg: string, status?: number) {
  // Never disable an SMTP node on client-side bad recipient email or parameter error (HTTP 400)
  if (status === 400 || /invalid_parameter|invalid.*recipient|bad.*request|duplicate_parameter/i.test(errorMsg)) {
    console.warn(`[EmailService] ⚠️ Recipient validation error on [${nodeId}]: ${errorMsg}. Node remains active.`);
    return;
  }

  const isQuota = status === 402 || /quota|limit|credit|exceeded|maximum|not enough/i.test(errorMsg);
  const isRateLimit = status === 429 || /rate|too many requests/i.test(errorMsg);
  const isAuth = status === 401 || status === 403 || /unauthorized|forbidden|invalid.*key|suspended/i.test(errorMsg);

  // If not a recognized infrastructure failure, do not disable the node for 15 minutes
  if (!isQuota && !isRateLimit && !isAuth) {
    console.warn(`[EmailService] ⚠️ Non-fatal error on [${nodeId}] (Status ${status}): ${errorMsg}. Node remains active.`);
    return;
  }

  // Quota: 2-hour cooldown; Rate limit: 15-second throttle; Auth error: 6-hour cooldown
  const cooldownMs = isQuota ? 2 * 60 * 60 * 1000 : isRateLimit ? 15 * 1000 : isAuth ? 6 * 60 * 60 * 1000 : 30 * 1000;

  nodeHealthMap.set(nodeId, {
    status: isQuota ? 'QUOTA_EXHAUSTED' : isRateLimit ? 'RATE_LIMITED' : isAuth ? 'AUTH_ERROR' : 'QUOTA_EXHAUSTED',
    exhaustedUntil: Date.now() + cooldownMs,
    failureCount: (nodeHealthMap.get(nodeId)?.failureCount || 0) + 1,
    lastError: errorMsg
  });

  console.warn(`[EmailService] ⚡ Node [${nodeId}] marked unavailable for ${Math.round(cooldownMs / 1000)}s due to: ${errorMsg}. Load balancer will route to next node.`);
}

function markNodeHealthy(nodeId: string) {
  if (nodeHealthMap.has(nodeId)) {
    nodeHealthMap.delete(nodeId);
  }
}

// Brevo Multi-Account Nodes (Node 1, Node 2, Node 3) are active and verified in pool.

/**
 * 🔄 Returns active Brevo account nodes for Load Balancing & Failover (Supports up to 5 nodes)
 */
function getBrevoNodes(): BrevoAccountNode[] {
  const nodes: BrevoAccountNode[] = [];

  const nodeConfigs = [
    { key: process.env.BREVO_API_KEY, email: process.env.BREVO_SENDER_EMAIL, name: process.env.BREVO_SENDER_NAME, id: 'Brevo-Node-1' },
    { key: process.env.BREVO_API_KEY_2, email: process.env.BREVO_SENDER_EMAIL_2, name: process.env.BREVO_SENDER_NAME_2, id: 'Brevo-Node-2' },
    { key: process.env.BREVO_API_KEY_3, email: process.env.BREVO_SENDER_EMAIL_3 || 'campusconnectvsb@gmail.com', name: process.env.BREVO_SENDER_NAME_3 || 'VSBEC IT Vault (Demo Purpose Only)', id: 'Brevo-Node-3' },
    { key: (process.env as any).BREVO_API_KEY_4, email: (process.env as any).BREVO_SENDER_EMAIL_4, name: (process.env as any).BREVO_SENDER_NAME_4, id: 'Brevo-Node-4' },
    { key: (process.env as any).BREVO_API_KEY_5, email: (process.env as any).BREVO_SENDER_EMAIL_5, name: (process.env as any).BREVO_SENDER_NAME_5, id: 'Brevo-Node-5' }
  ];

  for (const cfg of nodeConfigs) {
    if (cfg.key && cfg.key.trim()) {
      const defaultSender = cfg.id === 'Brevo-Node-2'
        ? 'campusvsb4743@gmail.com'
        : cfg.id === 'Brevo-Node-3'
        ? 'campusconnectvsb@gmail.com'
        : 'vsbecitc2428@gmail.com';

      const defaultSenderName = cfg.id === 'Brevo-Node-3'
        ? 'VSBEC IT Vault (Demo Purpose Only)'
        : 'VSBEC IT Department';

      nodes.push({
        nodeId: cfg.id,
        apiKey: cfg.key.trim(),
        senderEmail: cfg.email || defaultSender,
        senderName: cfg.name || defaultSenderName
      });
    }
  }

  return nodes;
}

/**
 * 🔄 Live Available Credits & Multi-Node Pool Health Monitor
 */
export interface EmailNodeLiveStatus {
  nodeId: string;
  provider: 'Brevo' | 'Resend' | 'SMTP';
  senderEmail: string;
  senderName: string;
  status: 'HEALTHY' | 'QUOTA_EXHAUSTED' | 'RATE_LIMITED' | 'AUTH_ERROR' | 'UNAVAILABLE';
  credits?: number | null;
  creditsType?: string;
  planType?: string;
  relayEnabled?: boolean;
  lastChecked: string;
  error?: string | null;
}

export async function getLiveEmailNodesStatus(): Promise<{
  nodes: EmailNodeLiveStatus[];
  totalAvailableCredits: number;
  healthyNodesCount: number;
  activeFallback: string;
}> {
  const brevoNodes = getBrevoNodes();
  const statuses: EmailNodeLiveStatus[] = [];
  let totalCredits = 0;
  let healthyCount = 0;

  for (const node of brevoNodes) {
    const health = nodeHealthMap.get(node.nodeId);
    let nodeStatus: 'HEALTHY' | 'QUOTA_EXHAUSTED' | 'RATE_LIMITED' | 'AUTH_ERROR' | 'UNAVAILABLE' =
      health ? health.status : 'HEALTHY';
    let credits: number | null = null;
    let planType = 'Free (300 / day)';
    let creditsType = 'sendLimit';
    let relayEnabled = true;
    let errorMsg: string | null = health?.lastError || null;

    try {
      const response = await fetch('https://api.brevo.com/v3/account', {
        method: 'GET',
        headers: {
          'api-key': node.apiKey,
          'accept': 'application/json'
        },
        signal: AbortSignal.timeout(5000)
      });

      if (response.ok) {
        const data: any = await response.json();
        if (data.plan && Array.isArray(data.plan) && data.plan.length > 0) {
          const mainPlan = data.plan[0];
          credits = typeof mainPlan.credits === 'number' ? mainPlan.credits : null;
          planType = mainPlan.type ? `${mainPlan.type.toUpperCase()}` : 'Free';
          creditsType = mainPlan.creditsType || 'sendLimit';
        }
        if (data.relay) {
          relayEnabled = !!data.relay.enabled;
        }
        if (credits !== null && credits > 0 && nodeStatus !== 'AUTH_ERROR') {
          nodeStatus = 'HEALTHY';
          markNodeHealthy(node.nodeId);
        } else if (credits === 0) {
          nodeStatus = 'QUOTA_EXHAUSTED';
        }
      } else {
        const errData: any = await response.json().catch(() => ({}));
        errorMsg = errData.message || `HTTP ${response.status}`;
        if (response.status === 401 || response.status === 403) {
          nodeStatus = 'AUTH_ERROR';
        } else if (response.status === 402) {
          nodeStatus = 'QUOTA_EXHAUSTED';
        }
      }
    } catch (err: any) {
      errorMsg = err.message || 'Network error';
      nodeStatus = 'UNAVAILABLE';
    }

    if (nodeStatus === 'HEALTHY') {
      healthyCount++;
      if (typeof credits === 'number') totalCredits += credits;
    }

    statuses.push({
      nodeId: node.nodeId,
      provider: 'Brevo',
      senderEmail: node.senderEmail,
      senderName: node.senderName,
      status: nodeStatus,
      credits,
      creditsType,
      planType,
      relayEnabled,
      lastChecked: new Date().toISOString(),
      error: errorMsg
    });
  }

  // Check Resend status
  const resendKey = process.env.RESEND_API_KEY;
  if (resendKey && resendKey.trim()) {
    const resendHealth = nodeHealthMap.get('Resend');
    statuses.push({
      nodeId: 'Resend-Node-1',
      provider: 'Resend',
      senderEmail: process.env.EMAIL_FROM || 'onboarding@resend.dev',
      senderName: 'VSBEC IT Department',
      status: resendHealth ? resendHealth.status : 'HEALTHY',
      credits: 100,
      creditsType: 'apiSendLimit',
      planType: 'Free Tier (100 / day)',
      relayEnabled: true,
      lastChecked: new Date().toISOString(),
      error: resendHealth?.lastError || null
    });
  }

  // Check SMTP Relay status
  const smtp = getSmtpTransporter();
  if (smtp) {
    statuses.push({
      nodeId: 'SMTP-Relay-Fallback',
      provider: 'SMTP',
      senderEmail: process.env.SMTP_USER || process.env.BREVO_SENDER_EMAIL || 'vsbecitc2428@gmail.com',
      senderName: 'VSBEC IT Department',
      status: 'HEALTHY',
      credits: null,
      creditsType: 'unlimitedRelay',
      planType: 'Direct SMTP Relay',
      relayEnabled: true,
      lastChecked: new Date().toISOString(),
      error: null
    });
  }

  return {
    nodes: statuses,
    totalAvailableCredits: totalCredits,
    healthyNodesCount: healthyCount,
    activeFallback: smtp ? 'SMTP Relay' : resendKey ? 'Resend' : 'Brevo HTTPS Pool (Port 443)'
  };
}

/**
 * ⚡ Intelligent Multi-Node Email Dispatcher (Round-Robin Load Balancing + Instant Quota Failover)
 */
export async function dispatchEmailThroughPool(
  to: string,
  recipientName: string,
  subject: string,
  htmlContent: string,
  customSenderName?: string
): Promise<{ success: boolean; messageId?: string; provider?: string; error?: string }> {
  const allNodes = getBrevoNodes();
  // Filter only healthy, non-exhausted nodes; if all temporarily exhausted, skip known AUTH_ERROR nodes first
  const availableNodes = allNodes.filter(n => isNodeAvailable(n.nodeId));
  const nonAuthErrorNodes = allNodes.filter(n => nodeHealthMap.get(n.nodeId)?.status !== 'AUTH_ERROR');
  const nodesToTry = availableNodes.length > 0
    ? availableNodes
    : (nonAuthErrorNodes.length > 0 ? nonAuthErrorNodes : allNodes);
  let lastErrorMsg = '';

  if (nodesToTry.length > 0) {
    const startIdx = roundRobinIndex % nodesToTry.length;
    roundRobinIndex++;

    for (let i = 0; i < nodesToTry.length; i++) {
      const activeNode = nodesToTry[(startIdx + i) % nodesToTry.length];
      const senderDisplayName = customSenderName || activeNode.senderName;

      try {
        const response = await fetch('https://api.brevo.com/v3/smtp/email', {
          method: 'POST',
          headers: {
            'api-key': activeNode.apiKey,
            'Content-Type': 'application/json',
            'accept': 'application/json'
          },
          body: JSON.stringify({
            sender: {
              name: senderDisplayName,
              email: activeNode.senderEmail
            },
            to: [{ email: to, name: recipientName }],
            subject,
            htmlContent
          }),
          signal: AbortSignal.timeout(8000)
        });

        const resData: any = await response.json().catch(() => ({}));

        if (response.ok) {
          markNodeHealthy(activeNode.nodeId);
          console.log(`[EmailService] ✅ Email dispatched via [${activeNode.nodeId} | <${activeNode.senderEmail}>] to ${to} (${resData.messageId})`);
          return { success: true, messageId: resData.messageId, provider: activeNode.nodeId };
        } else {
          lastErrorMsg = resData?.message || JSON.stringify(resData);
          console.warn(`[EmailService] ⚠️ ${activeNode.nodeId} returned status ${response.status}:`, lastErrorMsg);
          // Mark circuit breaker if limit reached or auth error
          markNodeExhausted(activeNode.nodeId, lastErrorMsg, response.status);
        }
      } catch (err: any) {
        lastErrorMsg = err.message || 'Brevo network error';
        console.warn(`[EmailService] ⚠️ Network error on ${activeNode.nodeId}:`, err.message);
      }
    }
  }

  // Priority 2: Fallback to Resend if Brevo pool is exhausted
  const resendKey = process.env.RESEND_API_KEY;
  if (resendKey && resendKey.trim() && isNodeAvailable('Resend')) {
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${resendKey.trim()}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          from: process.env.EMAIL_FROM || 'VSBEC IT Department <onboarding@resend.dev>',
          to: [to],
          subject,
          html: htmlContent
        }),
        signal: AbortSignal.timeout(8000)
      });

      const resData: any = await response.json().catch(() => ({}));
      if (response.ok) {
        markNodeHealthy('Resend');
        console.log(`[EmailService] ✅ Fallback email dispatched via Resend to ${to} (${resData.id})`);
        return { success: true, messageId: resData.id, provider: 'Resend' };
      } else {
        lastErrorMsg = resData?.message || JSON.stringify(resData);
        markNodeExhausted('Resend', lastErrorMsg, response.status);
      }
    } catch (err: any) {
      lastErrorMsg = err.message || 'Resend network error';
      console.warn(`[EmailService] Resend fallback network error:`, err.message);
    }
  }

  // Priority 3: Fallback to Nodemailer SMTP Relay / Direct Gmail
  const transporter = getSmtpTransporter();
  if (transporter) {
    try {
      const fromAddr = process.env.SMTP_FROM || process.env.BREVO_SENDER_EMAIL || process.env.EMAIL_USER || 'vsbecitc2428@gmail.com';
      const senderDisplayName = customSenderName || 'VSBEC IT Department';
      const info = await transporter.sendMail({
        from: `"${senderDisplayName}" <${fromAddr}>`,
        to,
        subject,
        html: htmlContent
      });
      console.log(`[EmailService] ✅ Fallback email dispatched via SMTP/Nodemailer to ${to} (${info.messageId})`);
      return { success: true, messageId: info.messageId, provider: 'SMTP' };
    } catch (err: any) {
      lastErrorMsg = err.message || 'SMTP network error';
      console.warn(`[EmailService] SMTP fallback network error:`, err.message);
    }
  }

  return { success: false, error: lastErrorMsg || 'All email dispatch nodes in pool exhausted.' };
}

// ─────────────────────────────────────────────────────────────────────────────
// 1. NEW TASK POSTED NOTIFICATION
// ─────────────────────────────────────────────────────────────────────────────

export interface NewTaskEmailPayload {
  to: string;
  studentName: string;
  registerNumber?: string;
  taskTitle: string;
  taskCategory?: string;
  deadline?: string | Date | null;
  creatorName?: string;
  submissionType?: string;
  portalUrl?: string;
}

export async function sendNewTaskPostedEmail(payload: NewTaskEmailPayload): Promise<{ success: boolean; messageId?: string; error?: string }> {
  const { to, studentName, registerNumber, taskTitle, taskCategory, deadline, creatorName, submissionType, portalUrl } = payload;
  const portalLink = getCanonicalPortalUrl(portalUrl);
  const subject = `📢 New Academic Assignment: "${taskTitle}" — VSBEC IT`;
  const currentDate = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }).toUpperCase();
  const formattedDeadline = formatDeadlineIST(deadline, 'No strict deadline specified');
  const safeStudentName = escapeHtml(studentName || 'Student');
  const safeRegisterNumber = escapeHtml(registerNumber || '');
  const safeTaskTitle = escapeHtml(taskTitle);
  const safeTaskCategory = escapeHtml(taskCategory || 'General Academic Task');
  const safeSubmissionType = escapeHtml(submissionType || 'Individual Submission');
  const safeCreatorName = escapeHtml(creatorName || 'Faculty / Coordinator');
  const safeSubject = escapeHtml(subject);

  const htmlContent = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${safeSubject}</title>
</head>
<body style="margin: 0; padding: 24px 8px; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; -webkit-font-smoothing: antialiased;">
  
  <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width: 620px; margin: 0 auto; background-color: #ffffff; border-radius: 12px; overflow: hidden; border: 1px solid #cbd5e1; box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.08);">
    
    <!-- Top Accent Stripe -->
    <tr>
      <td height="6" style="background: linear-gradient(90deg, #1e3a8a 0%, #d97706 50%, #1e3a8a 100%);"></td>
    </tr>

        <!-- Top Color Bar -->
    <tr>
      <td style="height: 5px; background: linear-gradient(90deg, #1e3a8a 0%, #2563eb 50%, #d97706 100%); font-size: 0; line-height: 0;">&nbsp;</td>
    </tr>
    <!-- Institutional Header -->
    <tr>
      <td style="padding: 28px 24px 20px 24px; background-color: #ffffff; border-bottom: 2px solid #3b82f6; text-align: center;">
        <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%">
          <tr>
            <td align="center" style="padding-bottom: 12px;">
              <img src="${COLLEGE_LOGO_URL}" alt="VSBEC IT Emblem" width="76" height="76" style="display: block; width: 76px; height: 76px; border-radius: 50%; border: 2px solid #d97706; box-shadow: 0 2px 8px rgba(0,0,0,0.15);" />
            </td>
          </tr>
          <tr>
            <td align="center">
              <h1 style="margin: 0 0 4px 0; font-size: 20px; font-weight: 900; color: #0f172a; letter-spacing: -0.01em; text-transform: uppercase; font-family: Georgia, 'Times New Roman', serif;">
                VSB Engineering College
              </h1>
              <h2 style="margin: 0 0 6px 0; font-size: 13px; font-weight: 700; color: #1e3a8a; letter-spacing: 0.08em; text-transform: uppercase;">
                Department of Information Technology
              </h2>
              <span style="display: inline-block; background-color: #eff6ff; border: 1px solid #bfdbfe; border-radius: 4px; padding: 3px 10px; font-size: 11px; font-weight: 700; color: #1d4ed8; letter-spacing: 0.05em;">
                OFFICIAL ACADEMIC TASK ASSIGNMENT
              </span>
            </td>
          </tr>
        </table>
      </td>
    </tr>

    <!-- Reference Bar -->
    <tr>
      <td style="background-color: #f8fafc; border-top: 1px solid #e2e8f0; border-bottom: 1px solid #e2e8f0; padding: 10px 24px; font-size: 11px;">
        <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%">
          <tr>
            <td align="left" style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; font-weight: 700; letter-spacing: 0.03em; color: #1e3a8a;">
              TASK: ${safeTaskTitle}
            </td>
            <td align="right" style="font-weight: 700; color: #b45309;">
              DATE: ${currentDate}
            </td>
          </tr>
        </table>
      </td>
    </tr>

    <!-- Content -->
    <tr>
      <td style="padding: 28px 24px;">
        
        <p style="margin: 0 0 16px 0; font-size: 15px; color: #0f172a;">
          Dear <b>${safeStudentName}</b> ${safeRegisterNumber ? `(${safeRegisterNumber})` : ''},
        </p>

        <p style="margin: 0 0 20px 0; font-size: 14px; color: #334155; line-height: 1.6;">
          A new official academic task has been posted for your class in the <b>VSB Academic Task Management Portal</b>. Please review the details below:
        </p>

        <!-- Task Metadata Table -->
        <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; margin-bottom: 24px; font-size: 13px;">
          <tr>
            <td style="padding: 12px 16px; border-bottom: 1px solid #e2e8f0; width: 35%; color: #64748b; font-weight: 600; text-transform: uppercase; font-size: 11px;">
              Assignment Title
            </td>
            <td style="padding: 12px 16px; border-bottom: 1px solid #e2e8f0; color: #0f172a; font-weight: 700;">
              ${safeTaskTitle}
            </td>
          </tr>
          <tr>
            <td style="padding: 12px 16px; border-bottom: 1px solid #e2e8f0; color: #64748b; font-weight: 600; text-transform: uppercase; font-size: 11px;">
              Category
            </td>
            <td style="padding: 12px 16px; border-bottom: 1px solid #e2e8f0; color: #1e3a8a; font-weight: 700;">
              ${safeTaskCategory}
            </td>
          </tr>
          <tr>
            <td style="padding: 12px 16px; border-bottom: 1px solid #e2e8f0; color: #64748b; font-weight: 600; text-transform: uppercase; font-size: 11px;">
              Submission Deadline
            </td>
            <td style="padding: 12px 16px; border-bottom: 1px solid #e2e8f0; font-weight: 700; color: #b45309;">
              ⏰ ${formattedDeadline}
            </td>
          </tr>
          <tr>
            <td style="padding: 12px 16px; border-bottom: 1px solid #e2e8f0; color: #64748b; font-weight: 600; text-transform: uppercase; font-size: 11px;">
              Mode of Submission
            </td>
            <td style="padding: 12px 16px; border-bottom: 1px solid #e2e8f0; color: #475569; font-weight: 600;">
              ${safeSubmissionType}
            </td>
          </tr>
          <tr>
            <td style="padding: 12px 16px; color: #64748b; font-weight: 600; text-transform: uppercase; font-size: 11px;">
              Posted By
            </td>
            <td style="padding: 12px 16px; color: #0f172a; font-weight: 600;">
              ${safeCreatorName}
            </td>
          </tr>
        </table>

        <!-- CTA Button -->
        <div style="text-align: center; margin: 28px 0 16px 0;">
          <a href="${portalLink}" style="display: inline-block; background: linear-gradient(135deg, #1d4ed8 0%, #2563eb 100%); color: #ffffff; text-decoration: none; font-size: 13px; font-weight: 800; letter-spacing: 0.05em; text-transform: uppercase; padding: 14px 32px; border-radius: 6px; border: 1px solid #1e40af; box-shadow: 0 4px 12px rgba(37, 99, 235, 0.25);">
            🚀 View & Submit Task on Portal
          </a>
        </div>
        ${getTelegramCommunityBoxHtml()}


      </td>
    </tr>

    <!-- Institutional Footer -->
    <tr>
      <td style="background-color: #f8fafc; border-top: 1px solid #e2e8f0; padding: 20px 24px; text-align: center; font-size: 11px; color: #64748b; line-height: 1.6;">
        <p style="margin: 0 0 6px 0; font-size: 12px; color: #334155; font-weight: 600; letter-spacing: 0.02em;">
          Developed and Maintained by <a href="https://tharunkumark4743.netlify.app/" style="color: #1d4ed8; text-decoration: underline; font-weight: 800;">Tharunkumar K</a>
        </p>
        <p style="margin: 6px 0 0 0; font-size: 10px; color: #94a3b8;">
          🔒 <i>CONFIDENTIALITY NOTICE: This transmission is intended solely for the registered student. Generated automatically by VSBEC IT DEPARTMENT.</i>
        </p>
      </td>
    </tr>

  </table>

</body>
</html>
  `;

  return await dispatchEmailThroughPool(to, studentName || 'Student', subject, htmlContent, 'VSBEC IT Department');
}

/**
 * 📢 Broadcast New Task Announcement Email to all Students in Assigned Classes
 */
export async function notifyNewTaskCreatedEmail(task: {
  id: string | number;
  title: string;
  category?: string;
  deadline?: string | Date | null;
  creator_name?: string;
  submission_type?: string;
  department_id?: string | null;
}, classIds: string[]): Promise<{ totalTargeted: number; sentCount: number; failedCount: number }> {
  try {
    const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const validClassIds = Array.isArray(classIds)
      ? Array.from(new Set(classIds.map(id => String(id || '').trim()).filter(id => uuidRe.test(id))))
      : [];

    let studentRows: any[] = [];
    const baseApprovalFilter = `
      role = 'STUDENT'
      AND email IS NOT NULL
      AND TRIM(email) != ''
      AND email LIKE '%@%'
      AND COALESCE(is_approved, true) = true
      AND COALESCE(is_active, true) = true
      AND COALESCE(status, 'ACTIVE') = 'ACTIVE'
      AND NOT EXISTS (
        SELECT 1 FROM notification_preferences np
        WHERE np.user_id = users.id AND np.email_enabled = false
      )
    `;

    if (validClassIds.length > 0) {
      const res = await pool.query(
        `SELECT full_name, register_number, email FROM users WHERE class_id = ANY($1::uuid[]) AND ${baseApprovalFilter}`,
        [validClassIds]
      );
      studentRows = res.rows;
    } else if (task.id && uuidRe.test(String(task.id).trim())) {
      const tcRes = await pool.query('SELECT class_id FROM task_classes WHERE task_id = $1', [task.id]);
      const dbClassIds = tcRes.rows.map((r: any) => String(r.class_id)).filter((id: string) => uuidRe.test(id));
      if (dbClassIds.length > 0) {
        const res = await pool.query(
          `SELECT full_name, register_number, email FROM users WHERE class_id = ANY($1::uuid[]) AND ${baseApprovalFilter}`,
          [dbClassIds]
        );
        studentRows = res.rows;
      } else if (task.department_id && uuidRe.test(String(task.department_id).trim())) {
        const res = await pool.query(
          `SELECT full_name, register_number, email FROM users
           WHERE (department_id = $1::uuid OR class_id IN (SELECT id FROM classes WHERE department_id = $1::uuid))
             AND ${baseApprovalFilter}`,
          [task.department_id]
        );
        studentRows = res.rows;
      } else {
        const res = await pool.query(
          `SELECT full_name, register_number, email FROM users WHERE ${baseApprovalFilter}`
        );
        studentRows = res.rows;
      }
    } else if (task.department_id && uuidRe.test(String(task.department_id).trim())) {
      const res = await pool.query(
        `SELECT full_name, register_number, email FROM users
         WHERE (department_id = $1::uuid OR class_id IN (SELECT id FROM classes WHERE department_id = $1::uuid))
           AND ${baseApprovalFilter}`,
        [task.department_id]
      );
      studentRows = res.rows;
    } else {
      const res = await pool.query(
        `SELECT full_name, register_number, email FROM users WHERE ${baseApprovalFilter}`
      );
      studentRows = res.rows;
    }

    // Deduplicate recipients by trimmed lowercase email
    const seenEmails = new Set<string>();
    const uniqueStudents: any[] = [];
    for (const row of studentRows) {
      const cleanEmail = String(row.email || '').trim();
      const key = cleanEmail.toLowerCase();
      if (cleanEmail && key.includes('@') && !seenEmails.has(key)) {
        seenEmails.add(key);
        uniqueStudents.push({ ...row, email: cleanEmail });
      }
    }

    if (uniqueStudents.length === 0) {
      console.log(`[EmailService] ℹ️ No eligible student emails found for new task "${task.title}".`);
      return { totalTargeted: 0, sentCount: 0, failedCount: 0 };
    }

    console.log(`[EmailService] 📢 Broadcasting New Task email for "${task.title}" to ${uniqueStudents.length} students...`);

    let sentCount = 0;
    let failedCount = 0;
    const sampleErrors: string[] = [];
    const BATCH_SIZE = 20;

    for (let i = 0; i < uniqueStudents.length; i += BATCH_SIZE) {
      const batch = uniqueStudents.slice(i, i + BATCH_SIZE);
      const results = await Promise.allSettled(
        batch.map(student =>
          sendNewTaskPostedEmail({
            to: student.email,
            studentName: student.full_name || 'Student',
            registerNumber: student.register_number,
            taskTitle: task.title,
            taskCategory: task.category,
            deadline: task.deadline,
            creatorName: task.creator_name,
            submissionType: task.submission_type
          })
        )
      );

      for (const r of results) {
        if (r.status === 'fulfilled' && r.value?.success) {
          sentCount++;
        } else {
          failedCount++;
          const errText = r.status === 'fulfilled' ? (r.value?.error || 'Unknown dispatch failure') : String(r.reason);
          if (sampleErrors.length < 3) sampleErrors.push(errText);
        }
      }

      if (i + BATCH_SIZE < uniqueStudents.length) {
        await new Promise(r => setTimeout(r, 25));
      }
    }

    if (failedCount > 0) {
      console.warn(`[EmailService] ⚠️ New Task email broadcast for "${task.title}": ${sentCount}/${uniqueStudents.length} sent, ${failedCount} failed. Sample: ${sampleErrors.join(' | ')}`);
    } else {
      console.log(`[EmailService] ✅ Successfully dispatched ${sentCount}/${uniqueStudents.length} new task email(s) for "${task.title}".`);
    }
    return { totalTargeted: uniqueStudents.length, sentCount, failedCount };
  } catch (err: any) {
    console.error('[EmailService] Error broadcasting new task email:', err.message);
    return { totalTargeted: 0, sentCount: 0, failedCount: 0 };
  }
}

/**
 * 🔄 Send Individual Task Reopened & Deadline Extended Email
 */
export interface TaskReopenedEmailPayload {
  to: string;
  studentName: string;
  registerNumber?: string;
  taskTitle: string;
  taskCategory?: string;
  deadline?: string | Date | null;
  newDeadline?: string | Date | null;
  reopenedBy?: string;
  reopenReason?: string;
  submissionType?: string;
  portalUrl?: string;
}

export async function sendTaskReopenedEmail(payload: TaskReopenedEmailPayload): Promise<{ success: boolean; messageId?: string; error?: string }> {
  const { to, studentName, registerNumber, taskTitle, taskCategory, reopenedBy, submissionType, portalUrl } = payload;
  const deadline = payload.newDeadline || payload.deadline;
  const portalLink = getCanonicalPortalUrl(portalUrl);
  const currentDate = new Date().toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });

  const parsedDeadline = parseDeadlineValue(deadline);
  const formattedDeadline = parsedDeadline
    ? parsedDeadline.toLocaleString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Asia/Kolkata'
      })
    : 'Open / Extended (No Strict Cutoff)';

  const refCode = `VSB-REOPEN-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
  const subject = `🔄 Assignment Reopened & Extended: "${taskTitle}" — VSBEC IT Vault`;

  const htmlContent = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Assignment Reopened</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1e293b;">
  <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width: 600px; margin: 24px auto; background-color: #ffffff; border-radius: 8px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);">
    <tr>
      <td style="background: linear-gradient(135deg, #ffffff 0%, #ecfdf5 100%); padding: 24px; text-align: left; border-bottom: 3px solid #10b981;">
        <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%">
          <tr>
            <td>
              <h1 style="margin: 0 0 4px 0; color: #0f172a; font-size: 16px; font-weight: 900; letter-spacing: 0.05em; text-transform: uppercase;">
                VSB Engineering College
              </h1>
              <h2 style="margin: 0 0 10px 0; color: #047857; font-size: 12px; font-weight: 700; text-transform: uppercase;">
                Department of Information Technology • Academic Portal
              </h2>
              <span style="display: inline-block; background-color: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 4px; padding: 3px 10px; font-size: 11px; font-weight: 700; color: #047857; letter-spacing: 0.05em;">
                🔄 ASSIGNMENT REOPENED & DEADLINE EXTENDED
              </span>
            </td>
          </tr>
        </table>
      </td>
    </tr>
    <tr>
      <td style="background-color: #f8fafc; border-top: 1px solid #e2e8f0; border-bottom: 1px solid #e2e8f0; padding: 10px 24px; font-size: 11px;">
        <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%">
          <tr>
            <td align="left" style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; font-weight: 700; letter-spacing: 0.03em; color: #047857;">
              TASK: ${taskTitle}
            </td>
            <td align="right" style="font-weight: 700; color: #b45309;">
              DATE: ${currentDate}
            </td>
          </tr>
        </table>
      </td>
    </tr>
    <tr>
      <td style="padding: 28px 24px;">
        <p style="margin: 0 0 16px 0; font-size: 15px; color: #0f172a;">
          Dear <b>${studentName}</b> ${registerNumber ? `(${registerNumber})` : ''},
        </p>
        <p style="margin: 0 0 20px 0; font-size: 14px; color: #334155; line-height: 1.6;">
          The submission window for the assignment <b>"${taskTitle}"</b> has been reopened and the deadline has been extended. If you have pending or incomplete submissions, please submit your proof on the portal before the new deadline.
        </p>
        <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; margin-bottom: 24px; font-size: 13px;">
          <tr>
            <td style="padding: 12px 16px; border-bottom: 1px solid #e2e8f0; width: 35%; color: #64748b; font-weight: 600; text-transform: uppercase; font-size: 11px;">
              Assignment Title
            </td>
            <td style="padding: 12px 16px; border-bottom: 1px solid #e2e8f0; color: #0f172a; font-weight: 700;">
              ${taskTitle}
            </td>
          </tr>
          <tr>
            <td style="padding: 12px 16px; border-bottom: 1px solid #e2e8f0; color: #64748b; font-weight: 600; text-transform: uppercase; font-size: 11px;">
              Category
            </td>
            <td style="padding: 12px 16px; border-bottom: 1px solid #e2e8f0; color: #1e3a8a; font-weight: 700;">
              ${taskCategory || 'General Academic Task'}
            </td>
          </tr>
          <tr>
            <td style="padding: 12px 16px; border-bottom: 1px solid #e2e8f0; color: #64748b; font-weight: 600; text-transform: uppercase; font-size: 11px;">
              New Extended Deadline
            </td>
            <td style="padding: 12px 16px; border-bottom: 1px solid #e2e8f0; font-weight: 700; color: #047857;">
              ⏰ ${formattedDeadline}
            </td>
          </tr>
          <tr>
            <td style="padding: 12px 16px; color: #64748b; font-weight: 600; text-transform: uppercase; font-size: 11px;">
              Extended By
            </td>
            <td style="padding: 12px 16px; color: #0f172a; font-weight: 600;">
              ${reopenedBy || 'HOD / Faculty'}
            </td>
          </tr>
        </table>
        <div style="text-align: center; margin: 28px 0 16px 0;">
          <a href="${portalLink}" style="display: inline-block; background: linear-gradient(135deg, #059669 0%, #10b981 100%); color: #ffffff; text-decoration: none; font-size: 13px; font-weight: 800; letter-spacing: 0.05em; text-transform: uppercase; padding: 14px 32px; border-radius: 6px; border: 1px solid #065f46; box-shadow: 0 4px 12px rgba(4, 120, 87, 0.25);">
            🚀 View & Submit Proof on Portal
          </a>
        </div>
      </td>
    </tr>
    <tr>
      <td style="background-color: #f8fafc; border-top: 1px solid #e2e8f0; padding: 20px 24px; text-align: center; font-size: 11px; color: #64748b; line-height: 1.6;">
        <p style="margin: 0 0 6px 0; font-size: 12px; color: #334155; font-weight: 600; letter-spacing: 0.02em;">
          Developed and Maintained by <a href="https://tharunkumark4743.netlify.app/" style="color: #1d4ed8; text-decoration: underline; font-weight: 800;">Tharunkumar K</a>
        </p>
        <p style="margin: 6px 0 0 0; font-size: 10px; color: #94a3b8;">
          🔒 <i>CONFIDENTIALITY NOTICE: This transmission is intended solely for the registered student. Generated automatically by VSBEC IT DEPARTMENT.</i>
        </p>
      </td>
    </tr>
  </table>
</body>
</html>
  `;

  return await dispatchEmailThroughPool(to, studentName, subject, htmlContent, 'VSBEC IT Department');
}

/**
 * 🔄 Broadcast Task Reopened & Deadline Extended Email to all Students in Assigned Classes (Background non-blocking)
 */
export async function notifyTaskReopenedEmail(task: {
  id: string | number;
  title: string;
  category?: string;
  deadline?: string | Date | null;
  reopened_by?: string;
  submission_type?: string;
}, classIds?: string[]) {
  try {
    let studentRows: any[] = [];
    const validClassIds = Array.isArray(classIds)
      ? classIds.filter(id => id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(id).trim()))
      : [];

    if (validClassIds.length > 0) {
      const res = await pool.query(
        `SELECT full_name, register_number, email FROM users WHERE class_id = ANY($1::uuid[]) AND role = 'STUDENT' AND email IS NOT NULL AND email != ''`,
        [validClassIds]
      );
      studentRows = res.rows;
    } else if (task.id) {
      const res = await pool.query(`
        SELECT u.full_name, u.register_number, u.email
        FROM users u
        WHERE u.role = 'STUDENT' AND u.email IS NOT NULL AND u.email != ''
          AND (
            u.class_id IN (SELECT class_id FROM task_classes WHERE task_id = $1)
            OR u.department_id IN (SELECT department_id FROM tasks WHERE id = $1)
          )
      `, [task.id]);
      studentRows = res.rows;
    } else {
      const res = await pool.query(
        `SELECT full_name, register_number, email FROM users WHERE role = 'STUDENT' AND email IS NOT NULL AND email != ''`
      );
      studentRows = res.rows;
    }

    if (studentRows.length === 0) return;

    console.log(`[EmailService] 🔄 Broadcasting Reopened Task email for "${task.title}" to ${studentRows.length} students...`);

    let sentCount = 0;
    let failedCount = 0;
    const BATCH_SIZE = 12;
    for (let i = 0; i < studentRows.length; i += BATCH_SIZE) {
      const batch = studentRows.slice(i, i + BATCH_SIZE);
      const results = await Promise.allSettled(batch.map(student => 
        sendTaskReopenedEmail({
          to: student.email,
          studentName: student.full_name,
          registerNumber: student.register_number,
          taskTitle: task.title,
          taskCategory: task.category,
          deadline: task.deadline,
          reopenedBy: task.reopened_by,
          submissionType: task.submission_type
        })
      ));
      for (const r of results) {
        if (r.status === 'fulfilled' && r.value?.success) sentCount++;
        else failedCount++;
      }
      if (i + BATCH_SIZE < studentRows.length) {
        await new Promise(r => setTimeout(r, 25));
      }
    }
    console.log(`[EmailService] ✅ Reopened task emails for "${task.title}": ${sentCount}/${studentRows.length} sent (${failedCount} failed).`);
  } catch (err: any) {
    console.error('[EmailService] Error broadcasting reopened task email:', err.message);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. TASK VERIFIED / REJECTED NOTIFICATION
// ─────────────────────────────────────────────────────────────────────────────

export interface EmailNotificationPayload {
  to: string;
  studentName: string;
  registerNumber?: string;
  taskTitle: string;
  status: 'VERIFIED' | 'REJECTED' | string;
  noteOrReason?: string;
  reason?: string;
  feedback?: string;
  reviewedBy?: string;
  reviewerRole?: string;
  taskCategory?: string;
  portalUrl?: string;
}

export async function sendTaskStatusEmail(payload: EmailNotificationPayload): Promise<{ success: boolean; messageId?: string; error?: string }> {
  const { to, studentName, registerNumber, taskTitle, status, portalUrl } = payload;
  const noteOrReason = payload.noteOrReason || payload.feedback || payload.reason || '';
  const isVerified = status === 'VERIFIED';
  const portalLink = getCanonicalPortalUrl(portalUrl);

  const subject = isVerified 
    ? `📜 Official Academic Notification: Submission Approved — "${taskTitle}" — VSBEC IT`
    : `⚠️ Action Required: Submission Needs Correction — "${taskTitle}" — VSBEC IT`;

  const badgeColor = isVerified ? '#059669' : '#dc2626';
  const badgeBg = isVerified ? '#f0fdf4' : '#fef2f2';
  const badgeBorder = isVerified ? '#86efac' : '#fca5a5';
  const statusText = isVerified ? 'VERIFIED & APPROVED' : 'REJECTED — CORRECTION REQUIRED';
  const currentDate = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).toUpperCase();
  const refCode = `VSBEC/IT/EVAL/${new Date().getFullYear()}/${Math.floor(1000 + Math.random() * 9000)}`;

  const htmlContent = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${subject}</title>
</head>
<body style="margin: 0; padding: 24px 8px; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; -webkit-font-smoothing: antialiased;">
  
  <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width: 620px; margin: 0 auto; background-color: #ffffff; border-radius: 12px; overflow: hidden; border: 1px solid #cbd5e1; box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.08);">
    
    <!-- Top Accent Stripe -->
    <tr>
      <td height="6" style="background: linear-gradient(90deg, #1e3a8a 0%, #d97706 50%, #1e3a8a 100%);"></td>
    </tr>

        <!-- Top Color Bar -->
    <tr>
      <td style="height: 5px; background: linear-gradient(90deg, #1e3a8a 0%, #2563eb 50%, #d97706 100%); font-size: 0; line-height: 0;">&nbsp;</td>
    </tr>
    <!-- Institutional Header -->
    <tr>
      <td style="padding: 28px 24px 20px 24px; background-color: #ffffff; border-bottom: 2px solid #3b82f6; text-align: center;">
        <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%">
          <tr>
            <td align="center" style="padding-bottom: 12px;">
              <img src="${COLLEGE_LOGO_URL}" alt="VSBEC IT Emblem" width="76" height="76" style="display: block; width: 76px; height: 76px; border-radius: 50%; border: 2px solid #d97706; box-shadow: 0 2px 8px rgba(0,0,0,0.15);" />
            </td>
          </tr>
          <tr>
            <td align="center">
              <h1 style="margin: 0 0 4px 0; font-size: 20px; font-weight: 900; color: #0f172a; letter-spacing: -0.01em; text-transform: uppercase; font-family: Georgia, 'Times New Roman', serif;">
                VSB Engineering College
              </h1>
              <h2 style="margin: 0 0 6px 0; font-size: 13px; font-weight: 700; color: #1e3a8a; letter-spacing: 0.08em; text-transform: uppercase;">
                Department of Information Technology
              </h2>
              <span style="display: inline-block; background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 4px; padding: 3px 10px; font-size: 11px; font-weight: 600; color: #475569; letter-spacing: 0.05em;">
                OFFICIAL ACADEMIC IT VAULT PORTAL
              </span>
            </td>
          </tr>
        </table>
      </td>
    </tr>

    <!-- Reference Bar -->
    <tr>
      <td style="background-color: #f8fafc; border-top: 1px solid #e2e8f0; border-bottom: 1px solid #e2e8f0; padding: 10px 24px; font-size: 11px;">
        <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%">
          <tr>
            <td align="left" style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; font-weight: 700; letter-spacing: 0.03em; color: #1e3a8a;">
              TASK: ${taskTitle}
            </td>
            <td align="right" style="font-weight: 700; color: #b45309;">
              DATE: ${currentDate}
            </td>
          </tr>
        </table>
      </td>
    </tr>

    <!-- Main Content -->
    <tr>
      <td style="padding: 28px 24px;">
        
        <!-- Recipient Details Box -->
        <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; margin-bottom: 20px; font-size: 13px;">
          <tr>
            <td style="padding: 12px 16px; border-bottom: 1px solid #e2e8f0; width: 35%; color: #64748b; font-weight: 600; text-transform: uppercase; font-size: 11px;">
              Student Name
            </td>
            <td style="padding: 12px 16px; border-bottom: 1px solid #e2e8f0; color: #0f172a; font-weight: 700;">
              ${studentName}
            </td>
          </tr>
          <tr>
            <td style="padding: 12px 16px; border-bottom: 1px solid #e2e8f0; color: #64748b; font-weight: 600; text-transform: uppercase; font-size: 11px;">
              Register Number
            </td>
            <td style="padding: 12px 16px; border-bottom: 1px solid #e2e8f0; font-family: monospace; font-weight: 700; color: #1e3a8a; font-size: 14px;">
              ${registerNumber}
            </td>
          </tr>
          <tr>
            <td style="padding: 12px 16px; color: #64748b; font-weight: 600; text-transform: uppercase; font-size: 11px;">
              Task / Assignment
            </td>
            <td style="padding: 12px 16px; color: #0f172a; font-weight: 700;">
              ${taskTitle}
            </td>
          </tr>
        </table>

        <!-- Formal Announcement -->
        <p style="margin: 0 0 16px 0; font-size: 14px; color: #334155; line-height: 1.6;">
          This official memorandum serves to inform you that your academic submission for the above-referenced assignment has been formally reviewed and evaluated by the department.
        </p>

        <!-- Status Seal Card -->
        <div style="background-color: ${badgeBg}; border: 2px solid ${badgeBorder}; border-radius: 8px; padding: 18px; text-align: center; margin: 20px 0;">
          <span style="font-size: 11px; font-weight: 800; color: #64748b; text-transform: uppercase; letter-spacing: 0.12em; display: block; margin-bottom: 6px;">
            EVALUATION STATUS
          </span>
          <span style="font-size: 18px; font-weight: 900; color: ${badgeColor}; letter-spacing: 0.05em;">
            ${isVerified ? '✅' : '⚠️'} ${statusText}
          </span>
        </div>

        <!-- Remarks Box -->
        ${noteOrReason ? `
        <div style="background-color: #ffffff; border: 1px solid #e2e8f0; border-left: 4px solid ${badgeColor}; border-radius: 6px; padding: 14px 16px; margin-bottom: 24px;">
          <span style="font-size: 11px; font-weight: 800; color: #475569; text-transform: uppercase; letter-spacing: 0.05em; display: block; margin-bottom: 6px;">
            ${isVerified ? '📝 Faculty Remarks & Assessment:' : '📌 Reason for Correction / Instructions:'}
          </span>
          <p style="margin: 0; font-size: 13.5px; color: #1e293b; line-height: 1.5; font-style: italic;">
            "${noteOrReason}"
          </p>
        </div>` : ''}

        <!-- CTA Button -->
        <div style="text-align: center; margin: 28px 0 16px 0;">
          <a href="${portalLink}" style="display: inline-block; background: linear-gradient(135deg, #1d4ed8 0%, #2563eb 100%); color: #ffffff; text-decoration: none; font-size: 13px; font-weight: 800; letter-spacing: 0.05em; text-transform: uppercase; padding: 14px 32px; border-radius: 6px; border: 1px solid #1e40af; box-shadow: 0 4px 12px rgba(37, 99, 235, 0.25);">
            ${isVerified ? '📊 Access Portal Scorecard' : '🔄 Access Portal to Resubmit'}
          </a>
        </div>

        <p style="margin: 20px 0 0 0; font-size: 12px; color: #64748b; line-height: 1.5; text-align: center;">
          For any academic inquiries regarding this evaluation, kindly contact your designated <b>Class Advisor</b>.
        </p>
        ${getTelegramCommunityBoxHtml()}


      </td>
    </tr>

    <!-- Institutional Footer -->
    <tr>
      <td style="background-color: #f8fafc; border-top: 1px solid #e2e8f0; padding: 20px 24px; text-align: center; font-size: 11px; color: #64748b; line-height: 1.6;">
        <p style="margin: 0 0 6px 0; font-size: 12px; color: #334155; font-weight: 600; letter-spacing: 0.02em;">
          Developed and Maintained by <a href="https://tharunkumark4743.netlify.app/" style="color: #1d4ed8; text-decoration: underline; font-weight: 800;">Tharunkumar K</a>
        </p>
        <p style="margin: 6px 0 0 0; font-size: 10px; color: #94a3b8;">
          🔒 <i>CONFIDENTIALITY NOTICE: This transmission is intended solely for the registered student. Generated automatically by VSBEC IT DEPARTMENT.</i>
        </p>
      </td>
    </tr>

  </table>

</body>
</html>
  `;

  return await dispatchEmailThroughPool(to, studentName, subject, htmlContent, 'VSBEC IT Department');
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. INCOMPLETE TASK DEADLINE ALERT (2 HOURS REMAINING)
// ─────────────────────────────────────────────────────────────────────────────

export interface DeadlineAlertEmailPayload {
  to: string;
  studentName: string;
  registerNumber?: string;
  taskTitle: string;
  deadline: string;
  remainingText?: string;
  portalUrl?: string;
}

export async function sendDeadlineAlertEmail(payload: DeadlineAlertEmailPayload): Promise<{ success: boolean; messageId?: string; error?: string }> {
  const { to, studentName, registerNumber, taskTitle, deadline, remainingText = '2 Hours Remaining', portalUrl } = payload;
  const portalLink = getCanonicalPortalUrl(portalUrl);
  const subject = `⏰ Urgent Reminder: ${remainingText} for "${taskTitle}" — VSBEC IT`;
  const currentDate = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }).toUpperCase();
  const formattedDeadline = formatDeadlineIST(deadline, 'Approaching Soon');
  const refCode = `VSBEC/IT/URGENT/DEADLINE/${new Date().getFullYear()}/${Math.floor(1000 + Math.random() * 9000)}`;

  const htmlContent = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${subject}</title>
</head>
<body style="margin: 0; padding: 24px 8px; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; -webkit-font-smoothing: antialiased;">
  
  <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width: 620px; margin: 0 auto; background-color: #ffffff; border-radius: 12px; overflow: hidden; border: 1px solid #cbd5e1; box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.08);">
    
    <!-- Top Urgent Stripe -->
    <tr>
      <td height="6" style="background: linear-gradient(90deg, #dc2626 0%, #f59e0b 50%, #dc2626 100%);"></td>
    </tr>

        <!-- Top Color Bar -->
    <tr>
      <td style="height: 5px; background: linear-gradient(90deg, #1e3a8a 0%, #2563eb 50%, #d97706 100%); font-size: 0; line-height: 0;">&nbsp;</td>
    </tr>
    <!-- Institutional Header -->
    <tr>
      <td style="padding: 28px 24px 20px 24px; background-color: #ffffff; border-bottom: 2px solid #dc2626; text-align: center;">
        <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%">
          <tr>
            <td align="center" style="padding-bottom: 12px;">
              <img src="${COLLEGE_LOGO_URL}" alt="VSBEC IT Emblem" width="76" height="76" style="display: block; width: 76px; height: 76px; border-radius: 50%; border: 2px solid #dc2626; box-shadow: 0 2px 8px rgba(0,0,0,0.15);" />
            </td>
          </tr>
          <tr>
            <td align="center">
              <h1 style="margin: 0 0 4px 0; font-size: 20px; font-weight: 900; color: #0f172a; letter-spacing: -0.01em; text-transform: uppercase; font-family: Georgia, 'Times New Roman', serif;">
                VSB Engineering College
              </h1>
              <h2 style="margin: 0 0 6px 0; font-size: 13px; font-weight: 700; color: #1e3a8a; letter-spacing: 0.08em; text-transform: uppercase;">
                Department of Information Technology
              </h2>
              <span style="display: inline-block; background-color: #fef2f2; border: 1px solid #fecaca; border-radius: 4px; padding: 3px 10px; font-size: 11px; font-weight: 800; color: #b91c1c; letter-spacing: 0.05em;">
                ⚠️ URGENT DEADLINE EXPIRATION NOTICE
              </span>
            </td>
          </tr>
        </table>
      </td>
    </tr>

    <!-- Reference Bar -->
    <tr>
      <td style="background-color: #f8fafc; border-top: 1px solid #e2e8f0; border-bottom: 1px solid #e2e8f0; padding: 10px 24px; font-size: 11px;">
        <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%">
          <tr>
            <td align="left" style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; font-weight: 700; letter-spacing: 0.03em; color: #b91c1c;">
              TASK: ${taskTitle}
            </td>
            <td align="right" style="font-weight: 700; color: #b45309;">
              DATE: ${currentDate}
            </td>
          </tr>
        </table>
      </td>
    </tr>

    <!-- Main Content -->
    <tr>
      <td style="padding: 28px 24px;">
        
        <p style="margin: 0 0 16px 0; font-size: 15px; color: #0f172a;">
          Dear <b>${studentName}</b> ${registerNumber ? `(${registerNumber})` : ''},
        </p>

        <!-- Urgent Alert Banner -->
        <div style="background-color: #fff1f2; border: 2px solid #fecdd3; border-radius: 8px; padding: 16px; margin-bottom: 20px; text-align: center;">
          <span style="font-size: 11px; font-weight: 800; color: #be123c; text-transform: uppercase; letter-spacing: 0.1em; display: block; margin-bottom: 4px;">
            DEADLINE APPROACHING
          </span>
          <span style="font-size: 18px; font-weight: 900; color: #9f1239;">
            ⏳ ${remainingText}
          </span>
        </div>

        <p style="margin: 0 0 20px 0; font-size: 14px; color: #334155; line-height: 1.6;">
          Our academic records indicate that you have <b>NOT yet completed or submitted</b> your assignment for <b>"${taskTitle}"</b>. The portal submission window will close strictly at the deadline specified below:
        </p>

        <!-- Metadata Box -->
        <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; margin-bottom: 24px; font-size: 13px;">
          <tr>
            <td style="padding: 12px 16px; border-bottom: 1px solid #e2e8f0; width: 35%; color: #64748b; font-weight: 600; text-transform: uppercase; font-size: 11px;">
              Assignment
            </td>
            <td style="padding: 12px 16px; border-bottom: 1px solid #e2e8f0; color: #0f172a; font-weight: 700;">
              ${taskTitle}
            </td>
          </tr>
          <tr>
            <td style="padding: 12px 16px; border-bottom: 1px solid #e2e8f0; color: #64748b; font-weight: 600; text-transform: uppercase; font-size: 11px;">
              Submission Status
            </td>
            <td style="padding: 12px 16px; border-bottom: 1px solid #e2e8f0; font-weight: 800; color: #dc2626;">
              ⚠️ PENDING / NOT SUBMITTED
            </td>
          </tr>
          <tr>
            <td style="padding: 12px 16px; color: #64748b; font-weight: 600; text-transform: uppercase; font-size: 11px;">
              Final Cut-off Time
            </td>
            <td style="padding: 12px 16px; font-weight: 800; color: #0f172a; font-family: monospace; font-size: 14px;">
              ⏰ ${formattedDeadline}
            </td>
          </tr>
        </table>

        <!-- Urgent Notice Box -->
        <div style="background-color: #fffbeb; border-left: 4px solid #d97706; border-radius: 6px; padding: 14px 16px; margin-bottom: 24px;">
          <p style="margin: 0; font-size: 12.5px; color: #92400e; font-weight: 600; line-height: 1.5;">
            📌 <b>Action Required:</b> Please upload your work and submit through the portal immediately to avoid late submission penalties or incomplete status in your internal assessment.
          </p>
        </div>

        <!-- CTA Button -->
        <div style="text-align: center; margin: 28px 0 16px 0;">
          <a href="${portalLink}" style="display: inline-block; background: linear-gradient(135deg, #dc2626 0%, #b91c1c 100%); color: #ffffff; text-decoration: none; font-size: 13px; font-weight: 800; letter-spacing: 0.05em; text-transform: uppercase; padding: 14px 32px; border-radius: 6px; border: 1px solid #991b1b; box-shadow: 0 4px 12px rgba(220, 38, 38, 0.35);">
            🚀 Submit Assignment Now
          </a>
        </div>
        ${getTelegramCommunityBoxHtml()}


      </td>
    </tr>

    <!-- Institutional Footer -->
    <tr>
      <td style="background-color: #f8fafc; border-top: 1px solid #e2e8f0; padding: 20px 24px; text-align: center; font-size: 11px; color: #64748b; line-height: 1.6;">
        <p style="margin: 0 0 6px 0; font-size: 12px; color: #334155; font-weight: 600; letter-spacing: 0.02em;">
          Developed and Maintained by <a href="https://tharunkumark4743.netlify.app/" style="color: #1d4ed8; text-decoration: underline; font-weight: 800;">Tharunkumar K</a>
        </p>
        <p style="margin: 6px 0 0 0; font-size: 10px; color: #94a3b8;">
          🔒 <i>CONFIDENTIALITY NOTICE: This transmission is intended solely for the registered student. Generated automatically by VSBEC IT DEPARTMENT.</i>
        </p>
      </td>
    </tr>

  </table>

</body>
</html>
  `;

  return await dispatchEmailThroughPool(to, studentName, subject, htmlContent, 'VSBEC IT Academic Desk');
}

/**
 * ⏰ Automated Scheduler: Scans tasks due within 2 hours for incomplete students and dispatches email alerts
 */
export async function triggerDeadlineUrgentEmailReminders(): Promise<{ dispatchedCount: number }> {
  try {
    const query = `
      SELECT DISTINCT 
        u.id as user_id, 
        u.full_name, 
        u.register_number, 
        u.email,
        t.id as task_id, 
        t.title as task_title, 
        t.deadline
      FROM users u
      JOIN task_classes tc ON tc.class_id = u.class_id
      JOIN tasks t ON t.id = tc.task_id
      LEFT JOIN task_submissions ts ON ts.task_id = t.id AND ts.user_id = u.id
      LEFT JOIN task_deadline_alerts tda ON tda.task_id = t.id AND tda.user_id = u.id AND tda.alert_type = '2_HOUR'
      WHERE u.role = 'STUDENT'
        AND u.email IS NOT NULL AND u.email != ''
        AND t.status = 'OPEN'
        AND (ts.id IS NULL OR ts.status = 'REJECTED')
        AND NOT EXISTS (
          SELECT 1 FROM teams tm_team
          WHERE tm_team.task_id = t.id
            AND (
              tm_team.leader_id = u.id
              OR EXISTS (
                SELECT 1 FROM team_members tm
                WHERE tm.team_id = tm_team.id AND tm.student_id = u.id AND tm.status = 'ACCEPTED'
              )
            )
            AND (
              tm_team.status IN ('SUBMITTED', 'APPROVED', 'VERIFIED')
              OR EXISTS (
                SELECT 1 FROM team_submissions ts2
                WHERE ts2.team_id = tm_team.id AND ts2.status IN ('PENDING', 'APPROVED', 'VERIFIED')
              )
            )
        )
        AND t.deadline IS NOT NULL
        AND t.deadline > CURRENT_TIMESTAMP
        AND t.deadline <= CURRENT_TIMESTAMP + INTERVAL '2 hours 15 minutes'
        AND tda.id IS NULL
      ORDER BY t.deadline ASC
    `;

    const res = await pool.query(query);
    if (res.rows.length === 0) return { dispatchedCount: 0 };

    console.log(`[EmailService] ⏰ Found ${res.rows.length} pending submissions due in <= 2 hours. Dispatching urgent emails...`);

    let count = 0;
    const BATCH_SIZE = 8;
    for (let i = 0; i < res.rows.length; i += BATCH_SIZE) {
      const batch = res.rows.slice(i, i + BATCH_SIZE);
      const successfulRows: any[] = [];

      await Promise.all(batch.map(async (row: any) => {
        try {
          const sendRes = await sendDeadlineAlertEmail({
            to: row.email,
            studentName: row.full_name,
            registerNumber: row.register_number,
            taskTitle: row.task_title,
            deadline: row.deadline,
            remainingText: '2 Hours Remaining'
          });

          if (sendRes.success) {
            count++;
            successfulRows.push(row);
          }
        } catch (err: any) {
          console.error(`[EmailService] Failed to send 2-hour deadline email to ${row.email}:`, err.message);
        }
      }));

      // Record alerts sent
      for (const s of successfulRows) {
        pool.query(
          `INSERT INTO task_deadline_alerts (task_id, user_id, alert_type) VALUES ($1, $2, '2_HOUR') ON CONFLICT (task_id, user_id, alert_type) DO NOTHING`,
          [s.task_id, s.user_id]
        ).catch(() => {});
      }

      if (i + BATCH_SIZE < res.rows.length) {
        await new Promise(r => setTimeout(r, 60));
      }
    }

    console.log(`[EmailService] ⏰ Successfully dispatched ${count} urgent deadline reminder emails.`);
    return { dispatchedCount: count };
  } catch (err: any) {
    console.error('[EmailService] triggerDeadlineUrgentEmailReminders error:', err.message);
    return { dispatchedCount: 0 };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. PASSWORD RESET OTP NOTIFICATION
// ─────────────────────────────────────────────────────────────────────────────

export interface PasswordResetOtpPayload {
  to: string;
  studentName?: string;
  name?: string;
  registerNumber?: string;
  otpCode?: string | number;
  otp?: string | number;
  expiresInMinutes?: number;
  expiryMinutes?: number;
  portalUrl?: string;
}

export async function sendPasswordResetOtpEmail(payload: PasswordResetOtpPayload): Promise<{ success: boolean; messageId?: string; error?: string }> {
  const { to, registerNumber } = payload;
  const studentName = payload.studentName || payload.name || 'User';
  const otpCode = String(payload.otpCode || payload.otp || '000000');
  const expiresInMinutes = payload.expiresInMinutes || payload.expiryMinutes || 10;
  const subject = `🔐 Security Verification Code: ${otpCode} — VSBEC IT`;
  const currentDate = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).toUpperCase();

  const htmlContent = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${subject}</title>
</head>
<body style="margin: 0; padding: 24px 8px; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; -webkit-font-smoothing: antialiased;">
  
  <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 12px; overflow: hidden; border: 1px solid #cbd5e1; box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.08);">
    
    <!-- Institutional Header -->
    <tr>
      <td style="padding: 28px 24px 20px 24px; background-color: #ffffff; border-bottom: 2px solid #3b82f6; text-align: center;">
        <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%">
          <tr>
            <td align="center" style="padding-bottom: 12px;">
              <img src="${COLLEGE_LOGO_URL}" alt="VSBEC IT Emblem" width="76" height="76" style="display: block; width: 76px; height: 76px; border-radius: 50%; border: 2px solid #d97706; box-shadow: 0 2px 8px rgba(0,0,0,0.15);" />
            </td>
          </tr>
          <tr>
            <td align="center">
              <h1 style="margin: 0 0 4px 0; font-size: 20px; font-weight: 900; color: #0f172a; letter-spacing: -0.01em; text-transform: uppercase; font-family: Georgia, 'Times New Roman', serif;">
                VSB Engineering College
              </h1>
              <h2 style="margin: 0 0 6px 0; font-size: 13px; font-weight: 700; color: #1e3a8a; letter-spacing: 0.08em; text-transform: uppercase;">
                Department of Information Technology
              </h2>
              <span style="display: inline-block; background-color: #eff6ff; border: 1px solid #bfdbfe; border-radius: 4px; padding: 3px 10px; font-size: 11px; font-weight: 700; color: #1d4ed8; letter-spacing: 0.05em;">
                SECURE IDENTITY VERIFICATION
              </span>
            </td>
          </tr>
        </table>
      </td>
    </tr>

    <!-- Reference Bar -->
    <tr>
      <td style="background-color: #f8fafc; border-top: 1px solid #e2e8f0; border-bottom: 1px solid #e2e8f0; padding: 10px 24px; font-size: 11px;">
        <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%">
          <tr>
            <td align="left" style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; font-weight: 700; letter-spacing: 0.03em; color: #1e3a8a;">
              SECURITY AUTHENTICATION
            </td>
            <td align="right" style="font-weight: 700; color: #b45309;">
              DATE: ${currentDate}
            </td>
          </tr>
        </table>
      </td>
    </tr>

    <!-- Main Content -->
    <tr>
      <td style="padding: 32px 24px;">
        
        <p style="margin: 0 0 12px 0; font-size: 15px; color: #0f172a;">
          Dear <b>${studentName}</b> ${registerNumber ? `(${registerNumber})` : ''},
        </p>

        <p style="margin: 0 0 20px 0; font-size: 14px; color: #475569; line-height: 1.6;">
          An official password reset request was initiated for your account on the <b>VSB Academic Task Management System</b>. To authenticate your identity and assign a new password, use the one-time verification code (OTP) below:
        </p>

        <!-- Easy-to-Copy OTP Code Box -->
        <div style="background: #f8fafc; border: 2px solid #cbd5e1; border-radius: 12px; padding: 22px 16px; margin: 24px auto; text-align: center; max-width: 340px;">
          <span style="font-size: 11px; font-weight: 800; color: #64748b; text-transform: uppercase; letter-spacing: 0.15em; display: block; margin-bottom: 10px;">
            ONE-TIME SECURITY CODE
          </span>
          <div style="background: #eff6ff; border: 2px dashed #3b82f6; border-radius: 8px; padding: 12px 20px; display: inline-block; user-select: all; -webkit-user-select: all; -moz-user-select: all; -ms-user-select: all; cursor: pointer;">
            <span style="font-family: 'Courier New', Courier, monospace, 'Lucida Console'; font-size: 38px; font-weight: 900; letter-spacing: 6px; color: #1e3a8a; display: block; user-select: all; -webkit-user-select: all;">${otpCode}</span>
          </div>
          <span style="font-size: 11.5px; color: #64748b; font-weight: 600; display: block; margin-top: 10px;">
            📋 <i>Tap or click code to select all & copy</i>
          </span>
        </div>

        <!-- Expiry & Security Notice -->
        <div style="background-color: #fffbeb; border: 1px solid #fde68a; border-left: 4px solid #d97706; border-radius: 6px; padding: 12px 16px; margin-bottom: 24px;">
          <p style="margin: 0; font-size: 12.5px; color: #92400e; font-weight: 600; line-height: 1.45;">
            ⚠️ <b>Notice:</b> This code is valid for exactly <b>${expiresInMinutes} minutes</b>. For security reasons, do not share or forward this verification code to anyone.
          </p>
        </div>

        <p style="margin: 0; font-size: 12px; color: #64748b; line-height: 1.5;">
          If you did not make this request, please disregard this email. Your portal credentials remain secure.
        </p>
        ${getTelegramCommunityBoxHtml()}


      </td>
    </tr>

    <!-- Institutional Footer -->
    <tr>
      <td style="background-color: #f8fafc; border-top: 1px solid #e2e8f0; padding: 20px 24px; text-align: center; font-size: 11px; color: #64748b; line-height: 1.6;">
        <p style="margin: 0 0 6px 0; font-size: 12px; color: #334155; font-weight: 600; letter-spacing: 0.02em;">
          Developed and Maintained by <a href="https://tharunkumark4743.netlify.app/" style="color: #1d4ed8; text-decoration: underline; font-weight: 800;">Tharunkumar K</a>
        </p>
        <p style="margin: 6px 0 0 0; font-size: 10px; color: #94a3b8;">
          🔒 <i>CONFIDENTIALITY NOTICE: This transmission is intended solely for the registered student. Generated automatically by VSBEC IT DEPARTMENT.</i>
        </p>
      </td>
    </tr>

  </table>

</body>
</html>
  `;

  return await dispatchEmailThroughPool(to, studentName, subject, htmlContent, 'VSBEC IT Security Desk');
}

export interface StudentRegistrationOtpPayload {
  to: string;
  studentName: string;
  registerNumber: string;
  className?: string;
  departmentName?: string;
  otpCode: string;
  expiresInMinutes?: number;
}

/**
 * 🎓 Dispatches an official 6-digit Brevo OTP email for new Student Self-Registration
 */
export async function sendStudentRegistrationOtpEmail(payload: StudentRegistrationOtpPayload): Promise<{ success: boolean; messageId?: string; error?: string }> {
  const { to, studentName, registerNumber, className = 'Assigned Section', departmentName = 'Information Technology' } = payload;
  const otpCode = String(payload.otpCode || '000000');
  const expiresInMinutes = payload.expiresInMinutes || 10;
  const subject = `🎓 Student Verification Code: ${otpCode} — VSBEC IT Task Manager`;
  const currentDate = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).toUpperCase();

  const htmlContent = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${subject}</title>
</head>
<body style="margin: 0; padding: 24px 8px; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; -webkit-font-smoothing: antialiased;">
  
  <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 12px; overflow: hidden; border: 1px solid #cbd5e1; box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.08);">
    
    <!-- Institutional Header -->
    <tr>
      <td style="padding: 28px 24px 20px 24px; background-color: #ffffff; border-bottom: 2px solid #2563eb; text-align: center;">
        <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%">
          <tr>
            <td align="center" style="padding-bottom: 12px;">
              <img src="${COLLEGE_LOGO_URL}" alt="VSBEC IT Emblem" width="76" height="76" style="display: block; width: 76px; height: 76px; border-radius: 50%; border: 2px solid #d97706; box-shadow: 0 2px 8px rgba(0,0,0,0.15);" />
            </td>
          </tr>
          <tr>
            <td align="center">
              <h1 style="margin: 0 0 4px 0; font-size: 20px; font-weight: 900; color: #0f172a; letter-spacing: -0.01em; text-transform: uppercase; font-family: Georgia, 'Times New Roman', serif;">
                VSB Engineering College
              </h1>
              <h2 style="margin: 0 0 6px 0; font-size: 13px; font-weight: 700; color: #1e3a8a; letter-spacing: 0.08em; text-transform: uppercase;">
                ${departmentName}
              </h2>
              <span style="display: inline-block; background-color: #eff6ff; border: 1px solid #bfdbfe; border-radius: 4px; padding: 3px 10px; font-size: 11px; font-weight: 700; color: #1d4ed8; letter-spacing: 0.05em;">
                STUDENT REGISTRATION VERIFICATION
              </span>
            </td>
          </tr>
        </table>
      </td>
    </tr>

    <!-- Reference Bar -->
    <tr>
      <td style="background-color: #f8fafc; border-top: 1px solid #e2e8f0; border-bottom: 1px solid #e2e8f0; padding: 10px 24px; font-size: 11px;">
        <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%">
          <tr>
            <td align="left" style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; font-weight: 700; letter-spacing: 0.03em; color: #1e3a8a;">
              STUDENT ONBOARDING SYSTEM
            </td>
            <td align="right" style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #64748b; font-weight: 500;">
              REF DATE: ${currentDate}
            </td>
          </tr>
        </table>
      </td>
    </tr>

    <!-- Salutation & Context -->
    <tr>
      <td style="padding: 24px 24px 16px 24px;">
        <p style="margin: 0 0 12px 0; font-size: 14px; line-height: 22px; color: #334155;">
          Dear <b>${studentName}</b>,
        </p>
        <p style="margin: 0 0 16px 0; font-size: 13px; line-height: 20px; color: #475569;">
          We received a student registration request for your profile on the <b>VSBEC IT Task Manager Portal</b>. Please enter the verification code below to verify your email address. Once verified, your profile will be sent to your <b>Class Advisor</b> for final roster verification.
        </p>
      </td>
    </tr>

    <!-- Registration Summary Table -->
    <tr>
      <td style="padding: 0 24px 20px 24px;">
        <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px;">
          <tr>
            <td style="padding: 10px 14px; font-size: 12px; color: #64748b; border-bottom: 1px solid #e2e8f0; width: 40%; font-weight: 600;">Register Number:</td>
            <td style="padding: 10px 14px; font-size: 12px; color: #0f172a; border-bottom: 1px solid #e2e8f0; font-weight: 700; font-family: monospace;">${registerNumber}</td>
          </tr>
          <tr>
            <td style="padding: 10px 14px; font-size: 12px; color: #64748b; border-bottom: 1px solid #e2e8f0; font-weight: 600;">Class / Section:</td>
            <td style="padding: 10px 14px; font-size: 12px; color: #0f172a; border-bottom: 1px solid #e2e8f0; font-weight: 700;">${className}</td>
          </tr>
          <tr>
            <td style="padding: 10px 14px; font-size: 12px; color: #64748b; font-weight: 600;">Department:</td>
            <td style="padding: 10px 14px; font-size: 12px; color: #0f172a; font-weight: 700;">${departmentName}</td>
          </tr>
        </table>
      </td>
    </tr>

    <!-- Secure OTP Display Box -->
    <tr>
      <td align="center" style="padding: 10px 24px 24px 24px;">
        <table role="presentation" border="0" cellpadding="0" cellspacing="0" style="margin: 0 auto; background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%); border: 2px dashed #2563eb; border-radius: 12px; padding: 20px 36px; text-align: center;">
          <tr>
            <td align="center">
              <span style="display: block; font-size: 11px; font-weight: 800; color: #1e40af; letter-spacing: 0.15em; text-transform: uppercase; margin-bottom: 8px;">
                Your 6-Digit Verification Code
              </span>
              <span style="font-family: 'Courier New', Courier, monospace; font-size: 38px; font-weight: 900; letter-spacing: 12px; color: #1e3a8a; padding-left: 12px; display: inline-block;">
                ${otpCode}
              </span>
              <span style="display: block; font-size: 11px; color: #64748b; margin-top: 10px; font-weight: 600;">
                ⏱️ Valid for exactly <b>${expiresInMinutes} minutes</b>. Do not share this code.
              </span>
            </td>
          </tr>
        </table>
      </td>
    </tr>

    <!-- Next Steps Notice -->
    <tr>
      <td style="padding: 0 24px 24px 24px;">
        <div style="background-color: #fffbeb; border-left: 4px solid #f59e0b; padding: 12px 16px; border-radius: 4px;">
          <p style="margin: 0; font-size: 12px; line-height: 18px; color: #92400e;">
            <b>What happens next?</b> After you enter this code on the portal, your account will be placed in <i>Pending Approval</i>. Your designated Class Advisor will review and approve your registration, granting full access to tasks, attendance, and placement tests.
          </p>
        </div>
      </td>
    </tr>

    <!-- Institutional Footer -->
    <tr>
      <td style="background-color: #f8fafc; border-top: 1px solid #e2e8f0; padding: 24px; text-align: center;">
        <p style="margin: 0 0 6px 0; font-size: 12px; color: #0f172a; font-weight: 800; text-transform: uppercase;">
          Department of ${departmentName}
        </p>
        <p style="margin: 0 0 10px 0; font-size: 11px; color: #475569;">
          VSB Engineering College, NH-67 Covai Road, Karur, Tamil Nadu — 639111
        </p>
        <p style="margin: 0 0 6px 0; font-size: 12px; color: #334155; font-weight: 600; letter-spacing: 0.02em;">
          Developed and Maintained by <a href="https://tharunkumark4743.netlify.app/" style="color: #1d4ed8; text-decoration: underline; font-weight: 800;">Tharunkumar K</a>
        </p>
        <p style="margin: 6px 0 0 0; font-size: 10px; color: #94a3b8;">
          🔒 <i>CONFIDENTIALITY NOTICE: This transmission is intended solely for ${to}. Generated automatically by VSBEC IT DEPARTMENT.</i>
        </p>
      </td>
    </tr>

  </table>

</body>
</html>
  `;

  return await dispatchEmailThroughPool(to, studentName, subject, htmlContent, 'VSBEC Student Admissions');
}

/**
 * Dispatches an official Task Pending Reminder email to an incomplete student.
 */
export async function sendTaskPendingReminderEmail(
  toOrPayload: string | {
    to: string;
    studentName: string;
    registerNumber?: string;
    className?: string;
    taskTitle: string;
    deadline?: string;
    category?: string;
    customMessage?: string;
    senderTitle?: string;
    senderRole?: string;
    senderName?: string;
  },
  argStudentName?: string,
  argRegisterNumber?: string,
  argClassName?: string,
  argTaskTitle?: string,
  argDeadline?: string,
  argCategory?: string,
  argCustomMessage?: string,
  argSenderTitle?: string
): Promise<{ success: boolean; provider?: string; error?: string }> {
  let to: string;
  let studentName: string;
  let registerNumber: string;
  let className: string;
  let taskTitle: string;
  let deadline: string;
  let category: string | undefined;
  let customMessage: string | undefined;
  let senderTitle: string | undefined;

  if (typeof toOrPayload === 'object' && toOrPayload !== null) {
    to = toOrPayload.to;
    studentName = toOrPayload.studentName;
    registerNumber = toOrPayload.registerNumber || '';
    className = toOrPayload.className || '';
    taskTitle = toOrPayload.taskTitle;
    deadline = toOrPayload.deadline || 'Approaching Soon';
    category = toOrPayload.category;
    customMessage = toOrPayload.customMessage;
    senderTitle = toOrPayload.senderTitle || (toOrPayload.senderRole ? `${toOrPayload.senderName || 'Faculty'} (${toOrPayload.senderRole})` : 'VSBEC IT Department');
  } else {
    to = toOrPayload as string;
    studentName = argStudentName || '';
    registerNumber = argRegisterNumber || '';
    className = argClassName || '';
    taskTitle = argTaskTitle || 'Academic Assignment';
    deadline = argDeadline || 'Approaching Soon';
    category = argCategory;
    customMessage = argCustomMessage;
    senderTitle = argSenderTitle;
  }
  const parsedReminderDeadline = parseDeadlineValue(deadline);
  const formattedDeadline = parsedReminderDeadline
    ? parsedReminderDeadline.toLocaleString('en-IN', {
        dateStyle: 'full',
        timeStyle: 'short',
        timeZone: 'Asia/Kolkata'
      })
    : 'Approaching Soon';

  const subject = `⚠️ URGENT ACTION: Pending Submission for "${taskTitle}" — VSBEC IT Department`;
  const portalLink = getCanonicalPortalUrl(typeof toOrPayload === 'object' ? (toOrPayload as any).portalUrl : undefined);
  const refCode = `VSBEC/IT/PENDING/${Date.now().toString(36).toUpperCase()}`;

  const htmlContent = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Pending Task Submission Alert</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1e293b;">

  <table align="center" border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width: 620px; margin: 24px auto; background-color: #ffffff; border-radius: 12px; overflow: hidden; border: 1px solid #cbd5e1; box-shadow: 0 10px 25px -5px rgba(15, 23, 42, 0.08);">
    
    <!-- Institutional Banner -->
    <tr>
      <td style="background: linear-gradient(135deg, #ffffff 0%, #fffbeb 100%); padding: 24px 28px; text-align: center; border-bottom: 4px solid #f59e0b;">
        <table align="center" border="0" cellpadding="0" cellspacing="0" style="margin: 0 auto 12px auto;">
          <tr>
            <td align="center" style="vertical-align: middle;">
              <img src="https://raw.githubusercontent.com/Tharun4743/IT_taskmanager/main/public/logo.png" alt="VSBEC Emblem" width="68" height="68" style="display: block; border-radius: 50%; border: 2px solid #d97706; box-shadow: 0 2px 8px rgba(0,0,0,0.12);" />
            </td>
          </tr>
        </table>
        <h1 style="margin: 0 0 4px 0; font-size: 18px; font-weight: 900; color: #0f172a; letter-spacing: 0.06em; text-transform: uppercase;">
          VSB ENGINEERING COLLEGE
        </h1>
        <p style="margin: 0; font-size: 13px; color: #b45309; font-weight: 700; letter-spacing: 0.04em;">
          DEPARTMENT OF INFORMATION TECHNOLOGY
        </p>
        <div style="margin-top: 8px;">
          <span style="display: inline-block; background: #eff6ff; border: 1px solid #bfdbfe; color: #1d4ed8; font-size: 10.5px; font-weight: 700; padding: 3px 12px; border-radius: 999px; text-transform: uppercase; letter-spacing: 0.08em;">
            VSBEC IT VAULT
          </span>
        </div>
      </td>
    </tr>

    <!-- Reference & Alert Header -->
    <tr>
      <td style="padding: 20px 28px 0 28px;">
        <table width="100%" border="0" cellpadding="0" cellspacing="0">
          <tr>
            <td style="font-size: 11px; color: #64748b; font-weight: 700; letter-spacing: 0.05em;">
              ${refCode}
            </td>
            <td align="right" style="font-size: 11px; color: #dc2626; font-weight: 800; letter-spacing: 0.05em; text-transform: uppercase;">
              ⚠️ ACTION REQUIRED
            </td>
          </tr>
        </table>
        <div style="border-bottom: 2px solid #e2e8f0; margin-top: 8px;"></div>
      </td>
    </tr>

    <!-- Main Body -->
    <tr>
      <td style="padding: 20px 28px 24px 28px;">
        <p style="margin: 0 0 14px 0; font-size: 15px; font-weight: 700; color: #0f172a;">
          Dear ${studentName} <span style="font-size: 13px; color: #64748b; font-weight: 600;">(${registerNumber || className})</span>,
        </p>
        
        <p style="margin: 0 0 18px 0; font-size: 13.5px; line-height: 1.6; color: #334155;">
          This is an official memorandum from the <b>${senderTitle || 'Department Head / Faculty Coordinator'}</b>. According to department records, you have not yet submitted your completion proof for the following academic task:
        </p>

        <!-- Task Summary Card -->
        <table width="100%" border="0" cellpadding="10" cellspacing="0" style="background-color: #fef2f2; border: 1px solid #fecaca; border-left: 4px solid #dc2626; border-radius: 6px; margin-bottom: 20px; font-size: 13px;">
          <tr>
            <td width="30%" style="font-weight: 700; color: #991b1b;">Task Title:</td>
            <td style="font-weight: 800; color: #0f172a; font-size: 14px;">${taskTitle}</td>
          </tr>
          ${category ? `
          <tr>
            <td style="font-weight: 700; color: #991b1b;">Category:</td>
            <td style="font-weight: 600; color: #1e293b;">${category}</td>
          </tr>` : ''}
          <tr>
            <td style="font-weight: 700; color: #991b1b;">Class Section:</td>
            <td style="font-weight: 600; color: #1e293b;">${className}</td>
          </tr>
          <tr>
            <td style="font-weight: 700; color: #991b1b;">Final Deadline:</td>
            <td style="font-weight: 800; color: #b91c1c;">${formattedDeadline}</td>
          </tr>
        </table>

        <!-- Custom HOD / Coordinator Directive Note -->
        ${customMessage ? `
        <div style="background-color: #ffffff; border: 1px solid #fed7aa; border-left: 4px solid #f97316; border-radius: 6px; padding: 14px 16px; margin-bottom: 20px;">
          <span style="font-size: 11px; font-weight: 800; color: #c2410c; text-transform: uppercase; letter-spacing: 0.05em; display: block; margin-bottom: 6px;">
            📢 Directive from ${senderTitle || 'Faculty Leadership'}:
          </span>
          <p style="margin: 0; font-size: 13.5px; color: #1e293b; line-height: 1.5; font-style: italic;">
            "${customMessage}"
          </p>
        </div>` : ''}

        <!-- Warning Callout -->
        <div style="background-color: #fffbeb; border: 1px solid #fef3c7; border-radius: 6px; padding: 12px 16px; margin-bottom: 24px;">
          <p style="margin: 0; font-size: 12.5px; color: #92400e; line-height: 1.45;">
            ⏳ <b>Urgent:</b> Please log in to the IT Vault Portal immediately to upload your screenshot / completion proof prior to deadline closing to avoid academic non-compliance.
          </p>
        </div>

        <!-- CTA Button -->
        <div style="text-align: center; margin: 28px 0 12px 0;">
          <a href="https://it-taskmanager.vercel.app/" style="display: inline-block; background-color: #dc2626; color: #ffffff; text-decoration: none; font-size: 13.5px; font-weight: 800; letter-spacing: 0.05em; text-transform: uppercase; padding: 14px 34px; border-radius: 6px; border: 1px solid #b91c1c; box-shadow: 0 4px 14px rgba(220, 38, 38, 0.35);">
            🚀 Submit Task Proof on VSBEC IT Vault
          </a>
        </div>
        <p style="text-align: center; font-size: 12.5px; color: #64748b; margin: 0 0 20px 0;">
          Official Portal Link: <a href="https://it-taskmanager.vercel.app/" style="color: #2563eb; text-decoration: underline; font-weight: 700;">https://it-taskmanager.vercel.app/</a>
        </p>
        ${getTelegramCommunityBoxHtml()}


      </td>
    </tr>

    <!-- Institutional Footer -->
    <tr>
      <td style="background-color: #f8fafc; border-top: 1px solid #e2e8f0; padding: 20px 24px; text-align: center; font-size: 11px; color: #64748b; line-height: 1.6;">
        <p style="margin: 0 0 6px 0; font-size: 12px; color: #334155; font-weight: 600; letter-spacing: 0.02em;">
          Developed and Maintained by <a href="https://tharunkumark4743.netlify.app/" style="color: #1d4ed8; text-decoration: underline; font-weight: 800;">Tharunkumar K</a>
        </p>
        <p style="margin: 6px 0 0 0; font-size: 10px; color: #94a3b8;">
          🔒 <i>CONFIDENTIALITY NOTICE: This transmission is intended solely for the registered student. Generated automatically by VSBEC IT DEPARTMENT.</i>
        </p>
      </td>
    </tr>

  </table>

</body>
</html>
  `;

  return await dispatchEmailThroughPool(to, studentName, subject, htmlContent, senderTitle || 'VSBEC IT Department Desk');
}

/**
 * Triggers batch email reminders to all incomplete students for a specific task across all its assigned classes.
 */
export async function triggerManualTaskPendingReminders(
  taskId: string | number,
  customMessage?: string,
  senderRole?: string,
  senderName?: string
): Promise<{ success: boolean; totalStudents: number; sentCount: number; failedCount: number; errors: string[] }> {
  try {
    const taskRes = await pool.query('SELECT * FROM tasks WHERE id = $1 LIMIT 1', [taskId]);
    const task = taskRes.rows[0];
    if (!task) {
      return { success: false, totalStudents: 0, sentCount: 0, failedCount: 0, errors: ['Task not found'] };
    }

    // 1. Resolve Target Classes for this task
    let targetClassIds: string[] = [];
    const tcRes = await pool.query('SELECT class_id FROM task_classes WHERE task_id = $1', [taskId]);
    if (tcRes.rows.length > 0) {
      targetClassIds = tcRes.rows.map(r => r.class_id);
    } else if (task.department_id) {
      const deptClassesRes = await pool.query('SELECT id FROM classes WHERE department_id = $1', [task.department_id]);
      targetClassIds = deptClassesRes.rows.map(r => r.id);
    } else {
      const allClassesRes = await pool.query('SELECT id FROM classes');
      targetClassIds = allClassesRes.rows.map(r => r.id);
    }

    if (targetClassIds.length === 0) {
      return { success: true, totalStudents: 0, sentCount: 0, failedCount: 0, errors: [] };
    }

    // 2. Query incomplete students using Universal Submission Evaluation (Individual & Team)
    const studentsRes = await pool.query(`
      SELECT DISTINCT 
        u.id, 
        u.full_name, 
        u.register_number, 
        u.email, 
        c.name as class_name
      FROM users u
      JOIN classes c ON c.id = u.class_id
      LEFT JOIN student_profiles sp ON sp.user_id = u.id
      WHERE u.role = 'STUDENT'
        AND COALESCE(u.is_approved, true) = true
        AND COALESCE(u.is_active, true) = true
        AND COALESCE(u.status, 'ACTIVE') = 'ACTIVE'
        AND u.class_id = ANY($1::uuid[])
        AND (
          $3::text = 'ALL'
          OR ($3::text = 'PLACEMENT_WILLING' AND sp.placement_status = 'Willing')
          OR ($3::text = 'PLACEMENT_UNWILLING' AND sp.placement_status = 'Unwilling')
        )
        AND u.email IS NOT NULL 
        AND TRIM(u.email) != ''
        AND NOT (
          EXISTS (
            SELECT 1 FROM task_submissions ts
            WHERE ts.task_id = $2
              AND ts.user_id = u.id
              AND ts.status IN ('SUBMITTED', 'PENDING', 'VERIFIED', 'NOT_PARTICIPATING')
          )
          OR
          EXISTS (
            SELECT 1 FROM teams t
            WHERE t.task_id = $2
              AND (
                t.leader_id = u.id 
                OR EXISTS (
                  SELECT 1 FROM team_members tm 
                  WHERE tm.team_id = t.id AND tm.student_id = u.id AND tm.status = 'ACCEPTED'
                )
              )
              AND (
                t.status IN ('SUBMITTED', 'APPROVED', 'VERIFIED')
                OR EXISTS (
                  SELECT 1 FROM team_submissions ts2
                  WHERE ts2.team_id = t.id AND ts2.status IN ('PENDING', 'APPROVED', 'VERIFIED')
                )
              )
          )
        )
      ORDER BY c.name ASC, u.register_number ASC
    `, [targetClassIds, taskId, task.target_audience || 'ALL']);

    const students = studentsRes.rows;
    if (students.length === 0) {
      return { success: true, totalStudents: 0, sentCount: 0, failedCount: 0, errors: [] };
    }

    // Deduplication check: Exclude students who already received a reminder for this task in the last 1 hour
    const safeTaskTitle = task.title ? String(task.title).replace(/[%_\\]/g, '\\$&') : '';
    const recentNotifsRes = await pool.query(`
      SELECT user_id FROM notifications
      WHERE type = 'TASK_PENDING_REMINDER'
        AND message LIKE $1
        AND created_at >= CURRENT_TIMESTAMP - INTERVAL '1 hour'
    `, [`%"${safeTaskTitle}"%`]);
    const recentSentSet = new Set(recentNotifsRes.rows.map((r: any) => r.user_id));

    const pendingStudents = students.filter((s: any) => !recentSentSet.has(s.id));

    console.log(`[EmailService] 📢 Task Pending Reminders for "${task.title}": Total Incomplete: ${students.length}, Already Notified (last 1h): ${recentSentSet.size}, Pending to Dispatch: ${pendingStudents.length}`);

    if (pendingStudents.length === 0) {
      return {
        success: true,
        totalStudents: students.length,
        sentCount: students.length,
        failedCount: 0,
        errors: []
      };
    }

    let sentCount = 0;
    let failedCount = 0;
    const errors: string[] = [];
    const successfulIds: string[] = [];

    const senderTitle = senderRole === 'HOD' 
      ? 'Head of the Department (HOD)' 
      : (senderRole === 'SUPREME_ADMIN'
          ? 'Supreme Administrator / Head of Department'
          : (senderName ? `${senderName} (${senderRole === 'CLASS_ADVISOR' ? 'Class Advisor' : (senderRole || 'Coordinator')})` : 'Department Coordinator'));

    // High-concurrency dispatch across Brevo multi-node load balancer pool (8 concurrent requests with 50ms pacing)
    const BATCH_SIZE = 8;
    for (let i = 0; i < pendingStudents.length; i += BATCH_SIZE) {
      const chunk = pendingStudents.slice(i, i + BATCH_SIZE);
      const promises = chunk.map(async (student) => {
        try {
          const res = await sendTaskPendingReminderEmail(
            student.email,
            student.full_name || 'Student',
            student.register_number || '',
            student.class_name || 'IT',
            task.title,
            task.deadline,
            task.category,
            customMessage,
            senderTitle
          );

          if (res.success) {
            sentCount++;
            successfulIds.push(student.id);
          } else {
            failedCount++;
            if (res.error) errors.push(`${student.email}: ${res.error}`);
          }
        } catch (err: any) {
          failedCount++;
          errors.push(`${student.email}: ${err.message || 'Unknown error'}`);
        }
      });

      await Promise.all(promises);
      if (i + BATCH_SIZE < pendingStudents.length) {
        await new Promise(r => setTimeout(r, 50));
      }
    }

    // High-speed bulk in-app notification insert (1 single query instead of hundreds of sequential inserts)
    const validUuids = successfulIds.filter(id => id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(id).trim()));
    if (validUuids.length > 0) {
      const deadlineText = task.deadline ? new Date(task.deadline).toLocaleString('en-IN') : 'Approaching Soon';
      try {
        await pool.query(`
          INSERT INTO notifications (user_id, message, type)
          SELECT u_id, $1, 'TASK_PENDING_REMINDER'
          FROM UNNEST($2::uuid[]) as u_id
        `, [`⚠️ Urgent Reminder: Submission pending for "${task.title}". Deadline: ${deadlineText}`, validUuids]);
      } catch (notifErr: any) {
        console.warn('[EmailService] Bulk notification insert notice:', notifErr.message);
      }
    }

    const totalSuccessful = sentCount + recentSentSet.size;
    console.log(`[EmailService] ✅ Completed Task Pending Reminders: ${sentCount} new sent + ${recentSentSet.size} previously sent = ${totalSuccessful}/${students.length} total notified.`);
    return {
      success: true,
      totalStudents: students.length,
      sentCount: totalSuccessful,
      failedCount,
      errors: errors.slice(0, 10)
    };
  } catch (err: any) {
    console.error('Error triggering manual task pending reminders:', err);
    return {
      success: false,
      totalStudents: 0,
      sentCount: 0,
      failedCount: 0,
      errors: [err.message || 'Failed to trigger reminders']
    };
  }
}


// ─────────────────────────────────────────────────────────────────────────────
// 7. NOTICE BOARD ANNOUNCEMENT NOTIFICATION
// ─────────────────────────────────────────────────────────────────────────────

export interface NoticeEmailPayload {
  to: string;
  studentName: string;
  registerNumber?: string;
  noticeId?: string | number;
  noticeTitle: string;
  noticeDescription: string;
  priority?: string;
  publisherName?: string;
  publisherRole?: string;
  attachmentUrl?: string | null;
  portalUrl?: string;
}

export async function sendNoticeAnnouncementEmail(payload: NoticeEmailPayload): Promise<{ success: boolean; messageId?: string; error?: string }> {
  const { to, studentName, registerNumber, noticeId, noticeTitle, noticeDescription, priority, publisherName, publisherRole, attachmentUrl, portalUrl } = payload;
  const portalLink = getCanonicalPortalUrl(portalUrl);
  const directNoticeUrl = noticeId ? `${portalLink}/?tab=notice-board&noticeId=${noticeId}` : `${portalLink}/?tab=notice-board`;
  const isUrgent = priority === 'URGENT' || priority === 'HIGH';

  const subject = isUrgent
    ? `🚨 Urgent Official Announcement: "${noticeTitle}" — VSBEC IT Department`
    : `📢 Official Department Notice: "${noticeTitle}" — VSBEC IT Department`;

  const priorityBadgeColor = priority === 'URGENT' ? '#dc2626' : priority === 'HIGH' ? '#ea580c' : '#2563eb';
  const priorityBadgeBg = priority === 'URGENT' ? '#fef2f2' : priority === 'HIGH' ? '#fff7ed' : '#eff6ff';
  const priorityLabel = priority === 'URGENT' ? '🚨 URGENT NOTICE' : priority === 'HIGH' ? '⚠️ HIGH PRIORITY' : '📢 OFFICIAL NOTICE';
  const currentDate = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).toUpperCase();

  // Convert raw URLs inside text into clickable links
  const formattedDescription = (noticeDescription || '')
    .replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" style="color: #2563eb; font-weight: 700; text-decoration: underline;" target="_blank">$1</a>')
    .replace(/\n/g, '<br/>');

  const htmlContent = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${subject}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; -webkit-font-smoothing: antialiased; color: #1e293b;">

  <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #f1f5f9; padding: 32px 12px;">
    <tr>
      <td align="center">

        <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="width: 100%; max-width: 640px; margin: 0 auto; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; overflow: hidden; box-shadow: 0 10px 30px -5px rgba(15, 23, 42, 0.08), 0 0 0 1px rgba(226, 232, 240, 0.8);">

          <!-- Top Gradient Accent Bar -->
          <tr>
            <td style="height: 6px; background: linear-gradient(90deg, #1e3a8a 0%, #2563eb 40%, ${priorityBadgeColor} 100%); font-size: 0; line-height: 0;">&nbsp;</td>
          </tr>

          <!-- Institutional Header -->
          <tr>
            <td style="padding: 30px 24px 22px 24px; background-color: #ffffff; border-bottom: 2px solid #3b82f6; text-align: center;">
              <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%">
                <tr>
                  <td align="center" style="padding-bottom: 14px;">
                    <img src="${COLLEGE_LOGO_URL}" alt="VSBEC IT Emblem" width="80" height="80" style="display: block; width: 80px; height: 80px; border-radius: 50%; border: 2px solid #d97706; box-shadow: 0 4px 10px rgba(0,0,0,0.12);" />
                  </td>
                </tr>
                <tr>
                  <td align="center">
                    <h1 style="margin: 0 0 4px 0; font-size: 21px; font-weight: 900; color: #0f172a; letter-spacing: -0.01em; text-transform: uppercase; font-family: Georgia, 'Times New Roman', serif;">
                      VSB Engineering College
                    </h1>
                    <h2 style="margin: 0 0 8px 0; font-size: 13px; font-weight: 700; color: #1e3a8a; letter-spacing: 0.08em; text-transform: uppercase;">
                      Department of Information Technology
                    </h2>
                    <span style="display: inline-block; background-color: ${priorityBadgeBg}; border: 1px solid ${priorityBadgeColor}; border-radius: 6px; padding: 4px 12px; font-size: 11px; font-weight: 800; color: ${priorityBadgeColor}; letter-spacing: 0.06em;">
                      ${priorityLabel}
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Reference Bar -->
          <tr>
            <td style="background-color: #f8fafc; border-top: 1px solid #e2e8f0; border-bottom: 1px solid #e2e8f0; padding: 12px 24px; font-size: 11px;">
              <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%">
                <tr>
                  <td align="left" style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; font-weight: 700; letter-spacing: 0.03em; color: #1e3a8a;">
                    DIGITAL NOTICE BOARD
                  </td>
                  <td align="right" style="font-weight: 700; color: #b45309;">
                    DATE: ${currentDate}
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Main Content -->
          <tr>
            <td style="padding: 30px 24px;">
              <p style="margin: 0 0 16px 0; font-size: 15px; color: #0f172a;">
                Dear <b>${studentName}</b> ${registerNumber ? `(${registerNumber})` : ''},
              </p>

              <p style="margin: 0 0 20px 0; font-size: 14px; color: #334155; line-height: 1.6;">
                A new official circular has been published on the <b>Department Digital Notice Board</b>:
              </p>

              <!-- Notice Summary Card -->
              <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-left: 5px solid ${priorityBadgeColor}; border-radius: 10px; padding: 20px 22px; margin-bottom: 24px; box-shadow: 0 2px 6px rgba(15, 23, 42, 0.03);">
                <div style="margin-bottom: 8px;">
                  <span style="display: inline-block; background-color: ${priorityBadgeBg}; color: ${priorityBadgeColor}; font-size: 10.5px; font-weight: 800; padding: 2px 8px; border-radius: 4px; text-transform: uppercase;">
                    ${priority || 'NORMAL'}
                  </span>
                </div>
                <h3 style="margin: 0 0 12px 0; font-size: 17px; font-weight: 800; color: #0f172a; line-height: 1.4;">
                  ${noticeTitle}
                </h3>
                <div style="margin: 0 0 16px 0; font-size: 14px; color: #334155; line-height: 1.65; white-space: normal; word-break: break-word;">
                  ${formattedDescription}
                </div>
                <div style="padding-top: 10px; border-top: 1px solid #e2e8f0; font-size: 11.5px; color: #64748b; font-weight: 600;">
                  🏛 Published By: <b>${publisherName || 'Faculty / HOD'}</b> ${publisherRole ? `(${publisherRole})` : ''}
                </div>
              </div>

              ${attachmentUrl ? `
              <!-- Attachment Download Button -->
              <div style="text-align: center; margin: 16px 0 24px 0;">
                <a href="${attachmentUrl}" target="_blank" style="display: inline-block; background-color: #f1f5f9; color: #1e3a8a; border: 1px solid #cbd5e1; text-decoration: none; font-size: 12.5px; font-weight: 700; padding: 10px 22px; border-radius: 6px;">
                  📎 Download Attached Document / Circular
                </a>
              </div>` : ''}

              <!-- Direct CTA Section -->
              <div style="text-align: center; margin: 26px 0 20px 0;">
                <a href="${directNoticeUrl}" target="_blank" style="display: inline-block; background: linear-gradient(135deg, #1e3a8a 0%, #2563eb 100%); color: #ffffff; text-decoration: none; font-size: 13.5px; font-weight: 800; letter-spacing: 0.04em; text-transform: uppercase; padding: 14px 36px; border-radius: 8px; box-shadow: 0 4px 14px rgba(37, 99, 235, 0.35);">
                  📋 View Notice on Digital Portal
                </a>
              </div>

              <!-- Portal Status & Feature Summary Box -->
              <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 16px 18px; margin: 20px 0;">
                <tr>
                  <td>
                    <p style="margin: 0 0 6px 0; font-size: 12.5px; font-weight: 800; color: #0f172a; text-transform: uppercase;">
                      🌐 Academic Portal Information
                    </p>
                    <p style="margin: 0 0 8px 0; font-size: 12px; color: #475569; line-height: 1.5;">
                      Direct Portal Link: <a href="${portalLink}" style="color: #2563eb; font-weight: 700; text-decoration: underline;" target="_blank">${portalLink}</a>
                    </p>
                    <p style="margin: 0; font-size: 11.5px; color: #64748b; line-height: 1.5;">
                      ✅ All existing accounts, tasks, LeetCode, and GitHub progress remain fully active and synced.
                    </p>
                  </td>
                </tr>
              </table>

              ${getTelegramCommunityBoxHtml()}

            </td>
          </tr>

          <!-- Institutional Footer -->
          <tr>
            <td style="background-color: #f8fafc; border-top: 1px solid #e2e8f0; padding: 22px 24px; text-align: center; font-size: 11px; color: #64748b; line-height: 1.6;">
              <p style="margin: 0 0 6px 0; font-size: 12px; color: #334155; font-weight: 600; letter-spacing: 0.02em;">
                Developed and Maintained by <a href="https://tharunkumark4743.netlify.app/" style="color: #1d4ed8; text-decoration: underline; font-weight: 800;">Tharunkumar K</a>
              </p>
              <p style="margin: 6px 0 0 0; font-size: 10px; color: #94a3b8;">
                🔒 <i>CONFIDENTIALITY NOTICE: This transmission is intended solely for registered students of the Department of Information Technology, VSB Engineering College.</i>
              </p>
            </td>
          </tr>

        </table>

      </td>
    </tr>
  </table>

</body>
</html>
  `;

  return await dispatchEmailThroughPool(to, studentName, subject, htmlContent, 'VSBEC IT Department Notices');
}

/**
 * Broadcasts an announcement email to all targeted students based on notice scope
 */
export async function notifyNoticeBoardAnnouncementEmail(notice: {
  id?: string | number;
  title: string;
  description: string;
  scope?: string;
  department_id?: string | number | null;
  class_id?: string | number | null;
  year?: string | number | null;
  priority?: string;
  attachment_url?: string | null;
  created_by?: string | number;
}): Promise<{ totalTargeted: number; totalDispatched: number }> {
  try {
    let query = `
      SELECT u.id, u.full_name, u.register_number, u.email, u.class_id, u.department_id 
      FROM users u
      LEFT JOIN classes c ON u.class_id = c.id
      WHERE u.role = 'STUDENT'
    `;
    const params: any[] = [];

    if (notice.scope === 'CLASS' && notice.class_id) {
      params.push(notice.class_id);
      query += ` AND u.class_id = $1`;
    } else if (notice.scope === 'YEAR' && notice.year) {
      params.push(notice.year);
      query += ` AND c.year = $1`;
    } else if (notice.scope === 'DEPARTMENT' && notice.department_id) {
      params.push(notice.department_id);
      query += ` AND (u.department_id = $1 OR c.department_id = $1)`;
    }

    const studentsRes = await pool.query(query, params);
    const rawStudents = studentsRes.rows;

    let publisherName = 'Department Faculty';
    let publisherRole = 'STAFF';
    if (notice.created_by) {
      const pubRes = await pool.query('SELECT full_name, role FROM users WHERE id = $1 LIMIT 1', [notice.created_by]);
      if (pubRes.rows[0]) {
        publisherName = pubRes.rows[0].full_name;
        publisherRole = pubRes.rows[0].role;
      }
    }

    // Resolve valid emails with Student Directory fallback
    const targetStudents: { email: string; full_name: string; register_number?: string }[] = [];
    const seenEmails = new Set<string>();

    for (const st of rawStudents) {
      let email = st.email ? st.email.trim() : '';

      if (email && email.includes('@') && !seenEmails.has(email.toLowerCase())) {
        seenEmails.add(email.toLowerCase());
        targetStudents.push({
          email,
          full_name: st.full_name,
          register_number: st.register_number
        });
      }
    }

    console.log(`[EmailService] 📢 Broadcasting Notice Board Announcement "${notice.title}" (Notice ID: ${notice.id || 'N/A'}) to ${targetStudents.length} verified student email(s)...`);

    let dispatchedCount = 0;
    const BATCH_SIZE = 8;
    for (let i = 0; i < targetStudents.length; i += BATCH_SIZE) {
      const batch = targetStudents.slice(i, i + BATCH_SIZE);
      const results = await Promise.allSettled(batch.map(st =>
        sendNoticeAnnouncementEmail({
          to: st.email,
          studentName: st.full_name,
          registerNumber: st.register_number,
          noticeId: notice.id ? String(notice.id) : undefined,
          noticeTitle: notice.title,
          noticeDescription: notice.description,
          priority: notice.priority,
          publisherName,
          publisherRole,
          attachmentUrl: notice.attachment_url
        })
      ));

      for (const res of results) {
        if (res.status === 'fulfilled' && res.value.success) {
          dispatchedCount++;
        }
      }

      // Small throttle interval to avoid API rate bursts
      if (i + BATCH_SIZE < targetStudents.length) {
        await new Promise(r => setTimeout(r, 60));
      }
    }

    console.log(`[EmailService] ✅ Completed Notice Board broadcast: ${dispatchedCount}/${targetStudents.length} emails dispatched successfully.`);
    return { totalTargeted: targetStudents.length, totalDispatched: dispatchedCount };
  } catch (err: any) {
    console.error('[EmailService] Error broadcasting notice board email:', err.message);
    return { totalTargeted: 0, totalDispatched: 0 };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 6. OFFICIAL PLACEMENT SKILL ASSESSMENT INVITATION & CAMPAIGN DISPATCHER
// ─────────────────────────────────────────────────────────────────────────────

export interface AssessmentInvitationPayload {
  to: string;
  studentName: string;
  registerNumber?: string;
  className?: string;
  classYear?: number | string;
  trackTitle: string;
  trackType: string;
  cutoffPercentage: number;
  durationMins: number;
  questionCount: number;
  deadline?: string;
  customInstructions?: string;
  senderName?: string;
  senderRole?: string;
  portalUrl?: string;
}

export async function sendAssessmentInvitationEmail(
  payload: AssessmentInvitationPayload
): Promise<{ success: boolean; messageId?: string; error?: string }> {
  const {
    to,
    studentName,
    registerNumber = '',
    className = 'Information Technology',
    classYear,
    trackTitle,
    cutoffPercentage,
    durationMins,
    questionCount,
    deadline,
    customInstructions,
    senderName,
    senderRole,
    portalUrl
  } = payload;

  // Fully dynamic candidate display name (full_name -> username -> registerNumber -> Student)
  const displayName = (studentName && studentName.trim())
    ? studentName.trim()
    : (registerNumber ? `Student (${registerNumber})` : 'Student');

  const subject = `${trackTitle} — Online Skill Assessment Invitation`;
  const portalLink = 'https://it-taskmanager.vercel.app/';

  const publisher = senderRole === 'HOD'
    ? 'Head of the Department (HOD)'
    : senderRole === 'SUPREME_ADMIN'
    ? 'Supreme Administrator / Head of Department'
    : (senderName ? `${senderName} (${senderRole === 'CLASS_ADVISOR' ? 'Class Advisor' : (senderRole || 'Coordinator')})` : 'VSBEC IT Vault');

  const htmlContent = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${trackTitle} - Institutional Skill Assessment</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f8fafc; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #334155;">

  <div style="max-width: 640px; margin: 30px auto; background-color: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 10px 25px -5px rgba(0,0,0,0.08); border: 1px solid #e2e8f0;">

    <!-- Top Institutional Banner -->
    <div style="background: linear-gradient(90deg, #4f46e5 0%, #2563eb 50%, #4f46e5 100%); padding: 10px 20px; text-align: center; color: #ffffff; font-size: 11.5px; font-weight: 900; letter-spacing: 0.12em; text-transform: uppercase;">
      ⚡ INSTITUTIONAL PLACEMENT & SKILL ASSESSMENT
    </div>

    <!-- Institutional Header -->
    <div style="background: linear-gradient(135deg, #ffffff 0%, #f0f9ff 50%, #e0f2fe 100%); padding: 32px 28px; text-align: center; border-bottom: 3px solid #0284c7;">
      <img src="https://raw.githubusercontent.com/Tharun4743/IT_taskmanager/main/public/logo.png" width="68" height="68" style="display: block; margin: 0 auto 12px auto; background: #ffffff; border-radius: 50%; border: 2px solid #0284c7; padding: 4px;" alt="VSBEC IT Vault Logo" />
      <p style="color: #0369a1; font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.14em; margin: 0 0 4px 0;">
        VSB Engineering College (Autonomous)
      </p>
      <h1 style="color: #0f172a; font-size: 21px; font-weight: 900; margin: 0 0 8px 0;">
        Department of Information Technology
      </h1>
      <div style="margin-top: 8px;">
        <span style="background: #e0f2fe; border: 1px solid #7dd3fc; color: #0369a1; font-size: 11px; font-weight: 700; padding: 4px 14px; border-radius: 999px; text-transform: uppercase; display: inline-block;">
          VSBEC IT VAULT
        </span>
      </div>
    </div>

    <div style="padding: 28px;">
      
      <!-- Assessment Notice Box -->
      <div style="background-color: #f0fdf4; border: 1.5px solid #86efac; border-left: 5px solid #16a34a; border-radius: 10px; padding: 16px 20px; margin: 0 0 24px 0;">
        <p style="font-size: 12.5px; font-weight: 800; color: #166534; text-transform: uppercase; letter-spacing: 0.05em; margin: 0 0 6px 0;">
          💡 PLACEMENT & TECHNICAL ASSESSMENT
        </p>
        <p style="font-size: 13px; color: #14532d; line-height: 1.55; margin: 0 0 6px 0;">
          You are invited to take the proctored online assessment module on the <strong>VSBEC IT Vault</strong> platform.
        </p>
        <p style="font-size: 12px; color: #166534; line-height: 1.5; margin: 0;">
          ℹ️ <em>Please ensure you attempt this assessment from a laptop/desktop with a working webcam enabled.</em>
        </p>
      </div>

      <!-- Candidate Greeting & Meta -->
      <p style="font-size: 16px; font-weight: 700; color: #0f172a; margin: 0 0 8px 0;">
        Dear ${displayName},
      </p>
      <p style="font-size: 13.5px; color: #475569; line-height: 1.6; margin: 0 0 20px 0;">
        You have been invited to participate in the benchmarking track: <strong style="color: #312e81;">"${trackTitle}"</strong>. Test your knowledge and experience real-time performance diagnostics!
      </p>

      <!-- Candidate Meta Pill -->
      <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px 16px; margin-bottom: 24px; font-size: 12px; color: #64748b;">
        <strong>Candidate:</strong> <span style="color: #0f172a; font-weight: 700;">${displayName}</span> &nbsp;•&nbsp;
        <strong>Reg No:</strong> <span style="color: #0f172a; font-family: monospace; font-weight: 600;">${registerNumber || 'N/A'}</span> &nbsp;•&nbsp;
        <strong>Class:</strong> <span style="color: #0f172a; font-weight: 600;">${className}${classYear ? ` (Year ${classYear})` : ''}</span>
      </div>

      <!-- Track Specifications Card -->
      <table width="100%" cellpadding="0" cellspacing="0" style="background: linear-gradient(135deg, #f0fdf4 0%, #f8fafc 100%); border: 1.5px solid #86efac; border-radius: 14px; padding: 18px; margin-bottom: 24px;">
        <tr>
          <td style="padding: 8px 12px; font-size: 13px; color: #475569;" width="50%">
            <p style="margin: 0 0 2px 0; font-size: 11px; text-transform: uppercase; color: #64748b; font-weight: 700;">Assessment Track</p>
            <p style="margin: 0; font-size: 15px; font-weight: 800; color: #0f172a;">${trackTitle}</p>
          </td>
          <td style="padding: 8px 12px; font-size: 13px; color: #475569;" width="50%">
            <p style="margin: 0 0 2px 0; font-size: 11px; text-transform: uppercase; color: #64748b; font-weight: 700;">Passing Benchmark</p>
            <p style="margin: 0; font-size: 15px; font-weight: 800; color: #16a34a;">${cutoffPercentage}% Target</p>
          </td>
        </tr>
        <tr>
          <td style="padding: 8px 12px; font-size: 13px; color: #475569;">
            <p style="margin: 0 0 2px 0; font-size: 11px; text-transform: uppercase; color: #64748b; font-weight: 700;">Duration & Length</p>
            <p style="margin: 0; font-size: 14px; font-weight: 700; color: #0f172a;">${durationMins} Mins • ${questionCount} Questions</p>
          </td>
          <td style="padding: 8px 12px; font-size: 13px; color: #475569;">
            <p style="margin: 0 0 2px 0; font-size: 11px; text-transform: uppercase; color: #64748b; font-weight: 700;">Module Status</p>
            <p style="margin: 0; font-size: 14px; font-weight: 800; color: #16a34a;">⚡ Live Active</p>
          </td>
        </tr>
      </table>

      ${customInstructions ? `
      <!-- Faculty Instructions -->
      <div style="background-color: #fffbeb; border-left: 4px solid #f59e0b; border-radius: 8px; padding: 14px 18px; margin-bottom: 24px;">
        <p style="margin: 0 0 4px 0; font-size: 12px; font-weight: 800; color: #b45309; text-transform: uppercase;">
          📌 Instructions from ${publisher}:
        </p>
        <p style="margin: 0; font-size: 13px; color: #78350f; line-height: 1.5;">
          ${customInstructions}
        </p>
      </div>
      ` : ''}

      <!-- Assessment Features -->
      <div style="background-color: #f1f5f9; border-radius: 12px; padding: 16px 20px; margin-bottom: 24px;">
        <p style="margin: 0 0 10px 0; font-size: 12px; font-weight: 800; color: #334155; text-transform: uppercase; letter-spacing: 0.05em;">
          🛡️ Assessment Features Included:
        </p>
        <ul style="margin: 0; padding-left: 18px; font-size: 12.5px; color: #475569; line-height: 1.6;">
          <li><strong>Anti-Cheat Verification:</strong> Web camera identity verification & full-screen proctoring.</li>
          <li><strong>Instant Automated Scorecard:</strong> Real-time question analysis and gap suggestions generated upon submission.</li>
          <li><strong>Remedial Learning Path:</strong> AI-powered remedial recommendations based on your identified skill gaps.</li>
        </ul>
      </div>

      <!-- Direct Portal Call to Action -->
      <div style="text-align: center; margin: 32px 0 16px 0;">
        <a href="https://it-taskmanager.vercel.app/" style="background: linear-gradient(135deg, #0284c7 0%, #0369a1 100%); color: #ffffff; text-decoration: none; font-size: 15px; font-weight: 800; padding: 14px 34px; border-radius: 12px; display: inline-block; box-shadow: 0 6px 16px rgba(2, 132, 199, 0.35);">
          🚀 Launch Assessment Room →
        </a>
      </div>
      <p style="text-align: center; font-size: 12.5px; color: #64748b; margin: 0 0 24px 0;">
        Official Portal Link: <a href="https://it-taskmanager.vercel.app/" style="color: #4f46e5; text-decoration: underline; font-weight: 800;">https://it-taskmanager.vercel.app/</a>
      </p>

      ${getTelegramCommunityBoxHtml()}

      <!-- Institutional Footer -->
      <div style="text-align: center; font-size: 11.5px; color: #64748b; border-top: 1px solid #e2e8f0; padding-top: 20px; margin-top: 20px;">
        <p style="font-weight: 700; color: #1e293b; margin: 0 0 4px 0;">
          VSBEC IT Vault • Placement & Technical Competency Platform
        </p>
        <p style="font-size: 11px; color: #64748b; margin: 0 0 4px 0;">
          Department of Information Technology, VSB Engineering College (Autonomous), Karur - 639111
        </p>
        <p style="font-size: 10.5px; color: #94a3b8; margin: 0;">
          Developed and Maintained by <a href="https://tharunkumark4743.netlify.app/" style="color: #64748b; text-decoration: underline; font-weight: 700;">Tharunkumar K</a>.
        </p>
      </div>

    </div>
  </div>

</body>
</html>
  `;

  return await dispatchEmailThroughPool(
    to,
    displayName,
    subject,
    htmlContent,
    'VSBEC IT Vault'
  );
}

export async function triggerAssessmentCampaignEmails(params: {
  track_type: string;
  track_title?: string;
  target_year?: string;
  target_class_id?: string;
  custom_instructions?: string;
  deadline?: string;
  senderRole?: string;
  senderName?: string;
  force_resend?: boolean;
}): Promise<{ totalTargeted: number; totalDispatched: number; failedCount: number; errors: string[] }> {
  try {
    const {
      track_type,
      track_title: passedTitle,
      target_year = 'ALL',
      target_class_id = 'ALL',
      custom_instructions,
      deadline,
      senderRole,
      senderName,
      force_resend = true
    } = params;

    // 1. Fetch Track Metadata
    const trackRes = await pool.query(`
      SELECT 
        track_type,
        COALESCE(MAX(track_title), 'General Aptitude Benchmark') as track_title,
        COUNT(id)::int as question_count,
        COALESCE(MAX(cutoff_percentage), 60.00) as cutoff_percentage,
        CASE 
          WHEN track_type = 'GENERAL_APTITUDE' THEN 15
          WHEN track_type = 'TECHNICAL_CORE' THEN 15
          ELSE 15
        END as duration_mins
      FROM assessment_questions
      WHERE is_active = true AND track_type = $1
      GROUP BY track_type
    `, [track_type]);

    const track = trackRes.rows[0] || {
      track_type,
      track_title: passedTitle || 'Placement Skill Benchmark',
      question_count: 5,
      cutoff_percentage: 60,
      duration_mins: 15
    };

    // 2. Query target students matching Year and Class
    let query = `
      SELECT u.id, u.full_name, u.username, u.register_number, u.email, u.telegram_chat_id,
             c.name as class_name, c.year as class_year
      FROM users u
      JOIN classes c ON c.id = u.class_id
      WHERE u.role = 'STUDENT'
        AND u.email IS NOT NULL AND TRIM(u.email) != ''
    `;
    const values: any[] = [];
    let idx = 1;

    if (target_year && target_year !== 'ALL') {
      query += ` AND c.year = $${idx++}`;
      values.push(parseInt(target_year, 10));
    }

    if (target_class_id && target_class_id !== 'ALL') {
      query += ` AND c.id = $${idx++}`;
      values.push(target_class_id);
    }

    query += ` ORDER BY c.year ASC, c.name ASC, u.register_number ASC`;

    const studentsRes = await pool.query(query, values);
    const students = studentsRes.rows;

    if (students.length === 0) {
      return { totalTargeted: 0, totalDispatched: 0, failedCount: 0, errors: [] };
    }

    // 3. Deduplication check: When force_resend is true (e.g. broadcast update), send to all students!
    let pendingStudents = students;
    let alreadyNotifiedCount = 0;
    if (!force_resend) {
      const safeTrackTitle = track.track_title ? String(track.track_title).replace(/[%_\\]/g, '\\$&') : '';
      const alreadySentRes = await pool.query(`
        SELECT user_id FROM notifications 
        WHERE type = 'ASSESSMENT_INVITATION' AND message LIKE $1
      `, [`%"${safeTrackTitle}"%`]);
      const alreadySentSet = new Set(alreadySentRes.rows.map((r: any) => r.user_id));
      alreadyNotifiedCount = alreadySentSet.size;
      pendingStudents = students.filter((s: any) => !alreadySentSet.has(s.id));
    }

    console.log(`[EmailService] 📢 Initiating Assessment Campaign for "${track.track_title}": Total Cohort: ${students.length}, Dispatching to: ${pendingStudents.length}`);

    if (pendingStudents.length === 0) {
      console.log(`[EmailService] ℹ️ All ${students.length} students have already received invitations for "${track.track_title}". No duplicate emails sent.`);
      return {
        totalTargeted: students.length,
        totalDispatched: students.length,
        failedCount: 0,
        errors: []
      };
    }

    let sentCount = 0;
    let failedCount = 0;
    const errors: string[] = [];
    const successfulIds: string[] = [];

    // High-performance concurrency across 3-node Brevo pool (9 concurrent with 50ms pacing)
    const BATCH_SIZE = 9;
    for (let i = 0; i < pendingStudents.length; i += BATCH_SIZE) {
      const chunk = pendingStudents.slice(i, i + BATCH_SIZE);
      const promises = chunk.map(async (student) => {
        try {
          const res = await sendAssessmentInvitationEmail({
            to: student.email,
            studentName: (student.full_name && student.full_name.trim()) || student.username || (student.register_number ? `Student (${student.register_number})` : 'Student'),
            registerNumber: student.register_number || '',
            className: student.class_name || 'IT',
            classYear: student.class_year,
            trackTitle: track.track_title,
            trackType: track.track_type,
            cutoffPercentage: Number(track.cutoff_percentage),
            durationMins: Number(track.duration_mins),
            questionCount: Number(track.question_count),
            deadline,
            customInstructions: custom_instructions,
            senderName,
            senderRole
          });

          if (res.success) {
            sentCount++;
            successfulIds.push(student.id);
          } else {
            failedCount++;
            if (res.error) errors.push(`${student.email}: ${res.error}`);
          }
        } catch (err: any) {
          failedCount++;
          errors.push(`${student.email}: ${err.message || 'Unknown error'}`);
        }
      });

      await Promise.all(promises);
      if (i + BATCH_SIZE < pendingStudents.length) {
        await new Promise(r => setTimeout(r, 50));
      }
    }

    // High-speed bulk in-app notification insert
    const validUuids = successfulIds.filter(id => id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(id).trim()));
    if (validUuids.length > 0) {
      try {
        await pool.query(`
          INSERT INTO notifications (user_id, message, type)
          SELECT u_id, $1, 'ASSESSMENT_INVITATION'
          FROM UNNEST($2::uuid[]) as u_id
        `, [`🎯 New Placement Assessment Assigned: "${track.track_title}". Cutoff: ${track.cutoff_percentage}%.`, validUuids]);
      } catch (e: any) {
        console.warn('[EmailService] Bulk assessment notification insert notice:', e.message);
      }
    }

    const totalSuccessful = sentCount + alreadyNotifiedCount;
    console.log(`[EmailService] ✅ Completed Assessment Campaign: ${sentCount} new sent + ${alreadyNotifiedCount} previously sent = ${totalSuccessful}/${students.length} total notified.`);
    return {
      totalTargeted: students.length,
      totalDispatched: totalSuccessful,
      failedCount,
      errors: errors.slice(0, 10)
    };
  } catch (err: any) {
    console.error('[EmailService] Error in triggerAssessmentCampaignEmails:', err.message);
    return { totalTargeted: 0, totalDispatched: 0, failedCount: 0, errors: [err.message] };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 12. APTITUDE & TECHNICAL SKILL ASSESSMENT RESULT SCORECARD EMAIL
// ─────────────────────────────────────────────────────────────────────────────

export interface AptitudeAssessmentResultEmailPayload {
  to: string;
  studentName: string;
  registerNumber?: string;
  className?: string;
  trackTitle: string;
  trackType: string;
  scorePercentage: number;
  correctCount: number;
  totalQuestions: number;
  cutoffPercentage: number;
  isPassed: boolean;
  timeTakenSeconds: number;
  categoryBreakdown?: Record<string, number>;
  strengths?: string[];
  gaps?: string[];
  proctorPhotoUrl?: string | null;
  portalUrl?: string;
}

export async function sendAptitudeAssessmentResultEmail(payload: AptitudeAssessmentResultEmailPayload): Promise<{ success: boolean; messageId?: string; error?: string }> {
  const {
    to,
    studentName,
    registerNumber,
    className,
    trackTitle,
    scorePercentage,
    correctCount,
    totalQuestions,
    cutoffPercentage,
    isPassed,
    timeTakenSeconds,
    categoryBreakdown = {},
    strengths = [],
    gaps = [],
    proctorPhotoUrl,
    portalUrl
  } = payload;

  const portalLink = getCanonicalPortalUrl(portalUrl);
  const subject = `${isPassed ? '🎯 PASSED' : '📊 SCORECARD'}: ${trackTitle} (${scorePercentage}%) — VSBEC IT Assessment`;
  const currentDate = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).toUpperCase();
  const mins = Math.floor(timeTakenSeconds / 60);
  const secs = timeTakenSeconds % 60;
  const timeTakenFormatted = `${mins}m ${secs}s`;
  const refCode = `VSB/APT/${new Date().getFullYear()}/${Math.floor(1000 + Math.random() * 9000)}`;

  // Category breakdown rows HTML
  const categoryRows = Object.entries(categoryBreakdown).map(([cat, pct]) => {
    const isGood = Number(pct) >= 70;
    const isMedium = Number(pct) >= 50;
    const color = isGood ? '#047857' : isMedium ? '#b45309' : '#b91c1c';
    const bg = isGood ? '#ecfdf5' : isMedium ? '#fffbeb' : '#fef2f2';
    const border = isGood ? '#a7f3d0' : isMedium ? '#fde68a' : '#fecaca';
    return `
      <tr>
        <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; color: #1e293b; font-weight: 600; font-size: 12.5px;">
          ${cat}
        </td>
        <td align="right" style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0;">
          <span style="display: inline-block; background-color: ${bg}; color: ${color}; border: 1px solid ${border}; font-weight: 800; font-size: 12px; padding: 2px 10px; border-radius: 9999px;">
            ${pct}%
          </span>
        </td>
      </tr>
    `;
  }).join('');

  // Strengths & Gaps pills HTML
  const strengthsHtml = strengths.length > 0 ? strengths.map(s => `
    <li style="margin-bottom: 4px; color: #065f46; font-size: 12px;">✅ <b>${s}</b></li>
  `).join('') : '<li style="color: #64748b; font-size: 12px;">— Completed with balanced baseline performance</li>';

  const gapsHtml = gaps.length > 0 ? gaps.map(g => `
    <li style="margin-bottom: 4px; color: #991b1b; font-size: 12px;">⚠️ <b>${g}</b></li>
  `).join('') : '<li style="color: #065f46; font-size: 12px;">🌟 Outstanding! Zero critical skill gaps identified.</li>';

  const htmlContent = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${subject}</title>
</head>
<body style="margin: 0; padding: 24px 8px; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; -webkit-font-smoothing: antialiased;">
  
  <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width: 620px; margin: 0 auto; background-color: #ffffff; border-radius: 14px; overflow: hidden; border: 1px solid #cbd5e1; box-shadow: 0 12px 30px -5px rgba(0, 0, 0, 0.08);">
    
    <!-- Top Accent Stripe -->
    <tr>
      <td height="6" style="background: linear-gradient(90deg, #1e3a8a 0%, #4f46e5 50%, #d97706 100%);"></td>
    </tr>

    <!-- Assessment Scorecard Top Banner -->
    <tr>
      <td style="background: linear-gradient(135deg, #1e1b4b 0%, #312e81 100%); padding: 10px 20px; text-align: center; border-bottom: 1px solid #4338ca;">
        <span style="display: inline-block; background-color: #6366f1; color: #ffffff; font-size: 10px; font-weight: 900; padding: 2px 8px; border-radius: 4px; text-transform: uppercase; letter-spacing: 0.08em; margin-right: 8px;">
          OFFICIAL
        </span>
        <span style="color: #e0e7ff; font-size: 11.5px; font-weight: 700; letter-spacing: 0.03em;">
          Institutional Placement & Skill Assessment Scorecard
        </span>
      </td>
    </tr>

    <!-- Institutional Header -->
    <tr>
      <td style="padding: 24px 24px 18px 24px; background-color: #ffffff; border-bottom: 2px solid #4f46e5; text-align: center;">
        <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%">
          <tr>
            <td align="center" style="padding-bottom: 10px;">
              <img src="${COLLEGE_LOGO_URL}" alt="VSBEC IT Emblem" width="72" height="72" style="display: block; width: 72px; height: 72px; border-radius: 50%; border: 2px solid #d97706; box-shadow: 0 2px 8px rgba(0,0,0,0.12);" />
            </td>
          </tr>
          <tr>
            <td align="center">
              <h1 style="margin: 0 0 3px 0; font-size: 19px; font-weight: 900; color: #0f172a; text-transform: uppercase; font-family: Georgia, 'Times New Roman', serif;">
                VSB Engineering College
              </h1>
              <h2 style="margin: 0 0 6px 0; font-size: 12.5px; font-weight: 700; color: #1e3a8a; letter-spacing: 0.06em; text-transform: uppercase;">
                Department of Information Technology
              </h2>
              <span style="display: inline-block; background-color: #eef2ff; border: 1px solid #c7d2fe; border-radius: 9999px; padding: 3px 12px; font-size: 11px; font-weight: 800; color: #4338ca; letter-spacing: 0.04em;">
                OFFICIAL ASSESSMENT PERFORMANCE SCORECARD
              </span>
            </td>
          </tr>
        </table>
      </td>
    </tr>

    <!-- Reference Bar -->
    <tr>
      <td style="background-color: #f8fafc; border-bottom: 1px solid #e2e8f0; padding: 10px 24px; font-size: 11px;">
        <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%">
          <tr>
            <td align="left" style="font-weight: 700; color: #4338ca;">
              REF: ${refCode}
            </td>
            <td align="right" style="font-weight: 700; color: #b45309;">
              DATE: ${currentDate}
            </td>
          </tr>
        </table>
      </td>
    </tr>

    <!-- Body Content -->
    <tr>
      <td style="padding: 26px 24px;">
        
        <p style="margin: 0 0 14px 0; font-size: 15px; color: #0f172a;">
          Dear <b>${studentName}</b> ${registerNumber ? `(Reg: <b>${registerNumber}</b>)` : ''}${className ? ` · Class ${className}` : ''},
        </p>

        <p style="margin: 0 0 20px 0; font-size: 13.5px; color: #334155; line-height: 1.6;">
          Your proctored test session for <b>${trackTitle}</b> has been evaluated and verified on the Institutional Skill Intelligence Engine. Below is your official scorecard and performance report:
        </p>

        <!-- 🌟 Hero Scorecard Banner -->
        <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="background: ${isPassed ? 'linear-gradient(135deg, #064e3b 0%, #047857 100%)' : 'linear-gradient(135deg, #1e293b 0%, #334155 100%)'}; border-radius: 12px; margin-bottom: 22px; color: #ffffff; box-shadow: 0 4px 14px rgba(0,0,0,0.12); overflow: hidden;">
          <tr>
            <td style="padding: 22px 20px;">
              <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%">
                <tr>
                  <td style="vertical-align: middle;">
                    <span style="display: inline-block; background-color: ${isPassed ? '#10b981' : '#f59e0b'}; color: #ffffff; font-size: 10px; font-weight: 900; text-transform: uppercase; padding: 3px 10px; border-radius: 9999px; letter-spacing: 0.05em; margin-bottom: 6px;">
                      ${isPassed ? '✓ ASSESSMENT PASSED' : '⚠️ REMEDIAL ACTION REQUIRED'}
                    </span>
                    <h3 style="margin: 2px 0 6px 0; font-size: 16px; font-weight: 800; color: #ffffff;">
                      ${trackTitle}
                    </h3>
                    <p style="margin: 0; font-size: 12px; color: #e2e8f0;">
                      Passing Benchmark Cutoff: <b>${cutoffPercentage}%</b>
                    </p>
                  </td>
                  <td align="right" style="vertical-align: middle; width: 130px;">
                    <div style="background-color: rgba(255, 255, 255, 0.15); border: 2px solid rgba(255, 255, 255, 0.3); border-radius: 12px; padding: 10px 14px; text-align: center;">
                      <span style="font-size: 10px; text-transform: uppercase; font-weight: 700; color: #cbd5e1; display: block;">Final Score</span>
                      <span style="font-size: 28px; font-weight: 900; color: #ffffff; line-height: 1.1; display: block; font-family: -apple-system, sans-serif;">
                        ${scorePercentage}%
                      </span>
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>

        <!-- Summary Metrics 3-Col Box -->
        <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; margin-bottom: 22px; font-size: 12px; text-align: center;">
          <tr>
            <td style="padding: 12px 10px; border-right: 1px solid #e2e8f0; width: 33.3%;">
              <span style="color: #64748b; font-size: 10.5px; text-transform: uppercase; font-weight: 700; display: block; margin-bottom: 3px;">Questions Solved</span>
              <strong style="color: #0f172a; font-size: 14px;">${correctCount} / ${totalQuestions}</strong>
            </td>
            <td style="padding: 12px 10px; border-right: 1px solid #e2e8f0; width: 33.3%;">
              <span style="color: #64748b; font-size: 10.5px; text-transform: uppercase; font-weight: 700; display: block; margin-bottom: 3px;">Time Taken</span>
              <strong style="color: #0f172a; font-size: 14px;">⏱️ ${timeTakenFormatted}</strong>
            </td>
            <td style="padding: 12px 10px; width: 33.3%;">
              <span style="color: #64748b; font-size: 10.5px; text-transform: uppercase; font-weight: 700; display: block; margin-bottom: 3px;">Proctor Status</span>
              <strong style="color: #047857; font-size: 13px;">🛡️ Verified</strong>
            </td>
          </tr>
        </table>

        <!-- Domain / Category Performance Breakdown -->
        ${categoryRows ? `
        <h4 style="margin: 0 0 10px 0; font-size: 13px; font-weight: 800; color: #1e293b; text-transform: uppercase; letter-spacing: 0.04em;">
          📊 Domain Performance Breakdown
        </h4>
        <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden; margin-bottom: 22px;">
          ${categoryRows}
        </table>
        ` : ''}

        <!-- Strengths & Focus Areas -->
        <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="margin-bottom: 22px;">
          <tr>
            <td style="padding: 14px 16px; background-color: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 8px; vertical-align: top; width: 50%;">
              <h5 style="margin: 0 0 8px 0; font-size: 12px; font-weight: 800; color: #166534; text-transform: uppercase;">
                🌟 Verified Strengths
              </h5>
              <ul style="margin: 0; padding-left: 14px;">
                ${strengthsHtml}
              </ul>
            </td>
            <td style="width: 12px;">&nbsp;</td>
            <td style="padding: 14px 16px; background-color: #fef2f2; border: 1px solid #fecaca; border-radius: 8px; vertical-align: top; width: 50%;">
              <h5 style="margin: 0 0 8px 0; font-size: 12px; font-weight: 800; color: #991b1b; text-transform: uppercase;">
                🎯 AI Remedial Focus
              </h5>
              <ul style="margin: 0; padding-left: 14px;">
                ${gapsHtml}
              </ul>
            </td>
          </tr>
        </table>

        <!-- Next Action Card -->
        <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #eef2ff; border: 1px solid #c7d2fe; border-radius: 10px; margin-bottom: 24px; padding: 14px 16px;">
          <tr>
            <td>
              <h4 style="margin: 0 0 6px 0; font-size: 13px; font-weight: 800; color: #3730a3;">
                🚀 Next Steps on VSB Skill Intelligence Portal:
              </h4>
              <p style="margin: 0 0 12px 0; font-size: 12px; color: #4338ca; line-height: 1.5;">
                Access your personalized <b>AI Remedial Modules</b>, interactive <b>Formula Cheat Sheets</b>, and 5-question micro-quizzes to target your identified gap areas.
              </p>
              <table role="presentation" border="0" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="border-radius: 6px; background: #4338ca;">
                    <a href="${portalLink}" target="_blank" style="font-size: 12.5px; font-family: sans-serif; color: #ffffff; text-decoration: none; border-radius: 6px; padding: 9px 20px; border: 1px solid #4338ca; display: inline-block; font-weight: 700;">
                      📊 Open Portal & Review Solutions →
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>

        ${getTelegramCommunityBoxHtml()}

      </td>
    </tr>

    <!-- Footer -->
    <tr>
      <td style="padding: 20px 24px; background-color: #f8fafc; border-top: 1px solid #e2e8f0; text-align: center; font-size: 11px; color: #64748b; line-height: 1.5;">
        <p style="margin: 0 0 4px 0; font-weight: 700; color: #0f172a;">
          Department of Information Technology • VSB Engineering College
        </p>
        <p style="margin: 0 0 4px 0;">
          NH-67, Karur-Coimbatore Highway, Karudayampalayam, Karur, Tamil Nadu 639111
        </p>
        <p style="margin: 0; color: #94a3b8; font-size: 10px;">
          This is an automated institutional assessment notification. Please do not reply directly to this email.
        </p>
      </td>
    </tr>
  </table>

</body>
</html>
  `;

  return dispatchEmailThroughPool(
    to,
    studentName,
    subject,
    htmlContent,
    'VSBEC IT Placement Assessment Engine'
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 13. INDUSTRY CODING ASSESSMENT RESULT SCORECARD EMAIL
// ─────────────────────────────────────────────────────────────────────────────

export interface CodingAssessmentResultEmailPayload {
  to: string;
  studentName: string;
  registerNumber?: string;
  className?: string;
  assessmentTitle: string;
  companyName: string;
  finalScore: number;
  passingScore: number;
  isPassed: boolean;
  timeTakenMinutes?: number;
  questionsAttempted?: Array<{
    title: string;
    score: number;
    maxMarks: number;
    language: string;
    publicTestsPassed: number;
    publicTestsTotal: number;
    hiddenTestsPassed: number;
    hiddenTestsTotal: number;
  }>;
  skillsAssessed?: string[];
  portalUrl?: string;
}

export async function sendCodingAssessmentResultEmail(payload: CodingAssessmentResultEmailPayload): Promise<{ success: boolean; messageId?: string; error?: string }> {
  const {
    to,
    studentName,
    registerNumber,
    className,
    assessmentTitle,
    companyName,
    finalScore,
    passingScore,
    isPassed,
    timeTakenMinutes = 60,
    questionsAttempted = [],
    skillsAssessed = [],
    portalUrl
  } = payload;

  const portalLink = getCanonicalPortalUrl(portalUrl);
  const subject = `${isPassed ? '🏆 QUALIFIED' : '📊 EVALUATION COMPLETED'}: ${companyName} Coding Qualifier (${finalScore}/100) — VSBEC IT`;
  const currentDate = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).toUpperCase();
  const refCode = `VSB/CODE/${new Date().getFullYear()}/${Math.floor(1000 + Math.random() * 9000)}`;

  // Question details rows HTML
  const questionRows = questionsAttempted.length > 0 ? questionsAttempted.map((q, idx) => {
    const isFull = q.score >= q.maxMarks;
    const isPartial = q.score > 0;
    const badgeColor = isFull ? '#047857' : isPartial ? '#b45309' : '#b91c1c';
    const badgeBg = isFull ? '#ecfdf5' : isPartial ? '#fffbeb' : '#fef2f2';
    const badgeBorder = isFull ? '#a7f3d0' : isPartial ? '#fde68a' : '#fecaca';

    return `
      <tr style="background-color: #ffffff;">
        <td style="padding: 12px 14px; border-bottom: 1px solid #e2e8f0;">
          <div style="font-weight: 700; color: #0f172a; font-size: 13px; margin-bottom: 2px;">
            Q${idx + 1}: ${q.title}
          </div>
          <div style="font-size: 11px; color: #64748b; font-mono;">
            Language: <strong style="color: #4f46e5;">${(q.language || 'cpp').toUpperCase()}</strong> · Public Tests: ${q.publicTestsPassed}/${q.publicTestsTotal} · Hidden Tests: ${q.hiddenTestsPassed}/${q.hiddenTestsTotal}
          </div>
        </td>
        <td align="right" style="padding: 12px 14px; border-bottom: 1px solid #e2e8f0; vertical-align: middle;">
          <span style="display: inline-block; background-color: ${badgeBg}; color: ${badgeColor}; border: 1px solid ${badgeBorder}; font-weight: 800; font-size: 13px; padding: 4px 12px; border-radius: 8px;">
            ${q.score} / ${q.maxMarks} pts
          </span>
        </td>
      </tr>
    `;
  }).join('') : `
    <tr>
      <td colspan="2" style="padding: 12px 14px; color: #64748b; font-size: 12px; text-align: center;">
        2 Problems Evaluated on Server Sandbox
      </td>
    </tr>
  `;

  // Skills assessed badges HTML
  const skillsBadges = skillsAssessed.length > 0 ? skillsAssessed.map(sk => `
    <span style="display: inline-block; background-color: #f1f5f9; color: #334155; border: 1px solid #cbd5e1; font-size: 11px; font-weight: 700; padding: 3px 9px; border-radius: 6px; margin-right: 6px; margin-bottom: 6px;">
      ${sk}
    </span>
  `).join('') : '<span style="color: #64748b; font-size: 11px;">Data Structures · Algorithms · Problem Solving</span>';

  const htmlContent = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${subject}</title>
</head>
<body style="margin: 0; padding: 24px 8px; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; -webkit-font-smoothing: antialiased;">
  
  <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width: 620px; margin: 0 auto; background-color: #ffffff; border-radius: 14px; overflow: hidden; border: 1px solid #cbd5e1; box-shadow: 0 12px 30px -5px rgba(0, 0, 0, 0.08);">
    
    <!-- Top Accent Stripe -->
    <tr>
      <td height="6" style="background: linear-gradient(90deg, #4f46e5 0%, #06b6d4 50%, #10b981 100%);"></td>
    </tr>

    <!-- Coding Qualifier Top Banner -->
    <tr>
      <td style="background: linear-gradient(135deg, #0f172a 0%, #1e1b4b 100%); padding: 10px 20px; text-align: center; border-bottom: 1px solid #3730a3;">
        <span style="display: inline-block; background-color: #10b981; color: #ffffff; font-size: 10px; font-weight: 900; padding: 2px 8px; border-radius: 4px; text-transform: uppercase; letter-spacing: 0.08em; margin-right: 8px;">
          OFFICIAL
        </span>
        <span style="color: #e0e7ff; font-size: 11.5px; font-weight: 700; letter-spacing: 0.03em;">
          Corporate Coding Qualifier & Live Proctoring Benchmark
        </span>
      </td>
    </tr>

    <!-- Institutional Header -->
    <tr>
      <td style="padding: 24px 24px 18px 24px; background-color: #ffffff; border-bottom: 2px solid #4f46e5; text-align: center;">
        <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%">
          <tr>
            <td align="center" style="padding-bottom: 10px;">
              <img src="${COLLEGE_LOGO_URL}" alt="VSBEC IT Emblem" width="72" height="72" style="display: block; width: 72px; height: 72px; border-radius: 50%; border: 2px solid #d97706; box-shadow: 0 2px 8px rgba(0,0,0,0.12);" />
            </td>
          </tr>
          <tr>
            <td align="center">
              <h1 style="margin: 0 0 3px 0; font-size: 19px; font-weight: 900; color: #0f172a; text-transform: uppercase; font-family: Georgia, 'Times New Roman', serif;">
                VSB Engineering College
              </h1>
              <h2 style="margin: 0 0 6px 0; font-size: 12.5px; font-weight: 700; color: #1e3a8a; letter-spacing: 0.06em; text-transform: uppercase;">
                Department of Information Technology
              </h2>
              <span style="display: inline-block; background-color: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 9999px; padding: 3px 12px; font-size: 11px; font-weight: 800; color: #065f46; letter-spacing: 0.04em;">
                OFFICIAL INDUSTRY CODING QUALIFIER REPORT
              </span>
            </td>
          </tr>
        </table>
      </td>
    </tr>

    <!-- Reference Bar -->
    <tr>
      <td style="background-color: #f8fafc; border-bottom: 1px solid #e2e8f0; padding: 10px 24px; font-size: 11px;">
        <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%">
          <tr>
            <td align="left" style="font-weight: 700; color: #4338ca;">
              REF: ${refCode}
            </td>
            <td align="right" style="font-weight: 700; color: #b45309;">
              DATE: ${currentDate}
            </td>
          </tr>
        </table>
      </td>
    </tr>

    <!-- Body Content -->
    <tr>
      <td style="padding: 26px 24px;">
        
        <p style="margin: 0 0 14px 0; font-size: 15px; color: #0f172a;">
          Dear <b>${studentName}</b> ${registerNumber ? `(Reg: <b>${registerNumber}</b>)` : ''}${className ? ` · Class ${className}` : ''},
        </p>

        <p style="margin: 0 0 20px 0; font-size: 13.5px; color: #334155; line-height: 1.6;">
          Your proctored solution for the <b>${assessmentTitle}</b> (${companyName}) has been compiled and evaluated against all public and hidden test cases on our isolated server-side sandbox.
        </p>

        <!-- 🌟 Hero Scorecard Banner -->
        <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="background: ${isPassed ? 'linear-gradient(135deg, #0f172a 0%, #1e1b4b 50%, #064e3b 100%)' : 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)'}; border-radius: 12px; margin-bottom: 22px; color: #ffffff; box-shadow: 0 4px 14px rgba(0,0,0,0.14); overflow: hidden;">
          <tr>
            <td style="padding: 22px 20px;">
              <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%">
                <tr>
                  <td style="vertical-align: middle;">
                    <span style="display: inline-block; background-color: ${isPassed ? '#10b981' : '#f59e0b'}; color: #ffffff; font-size: 10px; font-weight: 900; text-transform: uppercase; padding: 3px 10px; border-radius: 9999px; letter-spacing: 0.05em; margin-bottom: 6px;">
                      ${isPassed ? '✓ RECRUITMENT QUALIFIER PASSED' : 'COMPLETED'}
                    </span>
                    <h3 style="margin: 2px 0 4px 0; font-size: 16px; font-weight: 800; color: #ffffff;">
                      ${assessmentTitle}
                    </h3>
                    <p style="margin: 0; font-size: 12px; color: #94a3b8;">
                      Recruiter Partner: <strong style="color: #cbd5e1;">${companyName}</strong> · Passing Benchmark: <b>${passingScore}%</b>
                    </p>
                  </td>
                  <td align="right" style="vertical-align: middle; width: 140px;">
                    <div style="background-color: rgba(255, 255, 255, 0.12); border: 2px solid rgba(255, 255, 255, 0.25); border-radius: 12px; padding: 10px 14px; text-align: center;">
                      <span style="font-size: 10px; text-transform: uppercase; font-weight: 700; color: #94a3b8; display: block;">Total Score</span>
                      <span style="font-size: 28px; font-weight: 900; color: #10b981; line-height: 1.1; display: block; font-family: -apple-system, sans-serif;">
                        ${finalScore} <span style="font-size: 14px; color: #94a3b8;">/ 100</span>
                      </span>
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>

        <!-- Summary Metrics 3-Col Box -->
        <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; margin-bottom: 22px; font-size: 12px; text-align: center;">
          <tr>
            <td style="padding: 12px 10px; border-right: 1px solid #e2e8f0; width: 33.3%;">
              <span style="color: #64748b; font-size: 10.5px; text-transform: uppercase; font-weight: 700; display: block; margin-bottom: 3px;">Assigned Problems</span>
              <strong style="color: #0f172a; font-size: 14px;">2 (Random Pool)</strong>
            </td>
            <td style="padding: 12px 10px; border-right: 1px solid #e2e8f0; width: 33.3%;">
              <span style="color: #64748b; font-size: 10.5px; text-transform: uppercase; font-weight: 700; display: block; margin-bottom: 3px;">Assessment Duration</span>
              <strong style="color: #0f172a; font-size: 14px;">⏱️ ${timeTakenMinutes} Mins</strong>
            </td>
            <td style="padding: 12px 10px; width: 33.3%;">
              <span style="color: #64748b; font-size: 10.5px; text-transform: uppercase; font-weight: 700; display: block; margin-bottom: 3px;">Anti-Cheat Protocol</span>
              <strong style="color: #047857; font-size: 13px;">🛡️ Full Proctored</strong>
            </td>
          </tr>
        </table>

        <!-- Problem-by-Problem Evaluation Breakdown -->
        <h4 style="margin: 0 0 10px 0; font-size: 13px; font-weight: 800; color: #1e293b; text-transform: uppercase; letter-spacing: 0.04em;">
          💻 Problem Evaluation & Sandbox Results
        </h4>
        <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden; margin-bottom: 22px; font-size: 12px;">
          ${questionRows}
        </table>

        <!-- Skills Verified -->
        <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 14px 16px; margin-bottom: 22px;">
          <span style="display: block; font-size: 11px; font-weight: 800; color: #475569; text-transform: uppercase; margin-bottom: 8px;">
            🧠 Skills Matrix Updated in Institutional Profile:
          </span>
          <div>
            ${skillsBadges}
          </div>
        </div>

        <!-- Next Action Card -->
        <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 10px; margin-bottom: 24px; padding: 14px 16px;">
          <tr>
            <td>
              <h4 style="margin: 0 0 6px 0; font-size: 13px; font-weight: 800; color: #166534;">
                📈 Verified Technical Profile Transmitted:
              </h4>
              <p style="margin: 0 0 12px 0; font-size: 12px; color: #15803d; line-height: 1.5;">
                Your performance benchmarks have been logged in your official Student Skill Intelligence Profile and are accessible to <b>${companyName}</b> recruiters on the Industry Portal.
              </p>
              <table role="presentation" border="0" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="border-radius: 6px; background: #059669;">
                    <a href="${portalLink}" target="_blank" style="font-size: 12.5px; font-family: sans-serif; color: #ffffff; text-decoration: none; border-radius: 6px; padding: 9px 20px; border: 1px solid #059669; display: inline-block; font-weight: 700;">
                      🚀 View Placement Dashboard →
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>

        ${getTelegramCommunityBoxHtml()}

      </td>
    </tr>

    <!-- Footer -->
    <tr>
      <td style="padding: 20px 24px; background-color: #f8fafc; border-top: 1px solid #e2e8f0; text-align: center; font-size: 11px; color: #64748b; line-height: 1.5;">
        <p style="margin: 0 0 4px 0; font-weight: 700; color: #0f172a;">
          Department of Information Technology • VSB Engineering College
        </p>
        <p style="margin: 0 0 4px 0;">
          NH-67, Karur-Coimbatore Highway, Karudayampalayam, Karur, Tamil Nadu 639111
        </p>
        <p style="margin: 0; color: #94a3b8; font-size: 10px;">
          This is an automated institutional coding assessment notification. Please do not reply directly to this email.
        </p>
      </td>
    </tr>
  </table>

</body>
</html>
  `;

  return dispatchEmailThroughPool(
    to,
    studentName,
    subject,
    htmlContent,
    'VSBEC IT Industry Coding Qualifier'
  );
}

