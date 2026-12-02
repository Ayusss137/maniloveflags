// Flag Atlas — reviewer interface for community flag submissions.
import { SITE_NAME, $, $$, esc, api, toast, state, openAuth, fmtDate } from './common.js';

let ov, tab = 'pending', onChange = null;

export async function openReview(opts = {}) {
  onChange = opts.onChange;
  ov = $('#review');
  if (!state.user || state.user.role !== 'admin') {
    return openAuth('Reviewer access required. Sign in with a reviewer account.', (u) => { if (u?.role === 'admin') openReview(opts); else if (u) toast('This account is not a reviewer.'); });
  }
  ov.classList.remove('hidden');
  history.replaceState(null, '', '#/review');
  draw();
}
function close() { ov.classList.add('hidden'); if (location.hash === '#/review') history.replaceState(null, '', '#/'); }

async function draw() {
  let j;
  try { j = await api('/api/admin/submissions?status=' + tab); } catch (e) { ov.innerHTML = `<div class="ov-body">${esc(e.message)}</div>`; return; }
  const c = j.counts;
  ov.innerHTML = `<div class="ov-head"><span class="ov-t">Review · community flag submissions</span><button class="icon-btn" data-x aria-label="Close">×</button></div>
  <div class="ov-body">
    <div class="rv-tabs">${['pending', 'approved', 'rejected'].map((t) => `<button class="${tab === t ? 'on' : ''}" data-tab="${t}">${t[0].toUpperCase() + t.slice(1)} <span class="count" style="${tab === t ? '' : 'background:var(--line-2)'}">${c[t] || ''}</span></button>`).join('')}</div>
    ${j.submissions.length ? j.submissions.map(card).join('') : `<p class="empty">No ${tab} submissions.</p>`}
  </div>`;
  $('[data-x]', ov).onclick = close;
  $$('[data-tab]', ov).forEach((b) => (b.onclick = () => { tab = b.dataset.tab; draw(); }));
  $$('[data-decide]', ov).forEach((b) => (b.onclick = async () => {
    const card = b.closest('.rv-card'); const id = card.dataset.id;
    const decision = b.dataset.decide;
    const public_reason = $('[name=public]', card).value.trim();
    const review_notes = $('[name=internal]', card).value.trim();
    if (decision === 'rejected' && !public_reason) { toast('Please add a public reason when rejecting.'); $('[name=public]', card).focus(); return; }
    b.disabled = true;
    try {
      await api(`/api/admin/submissions/${id}/review`, { body: { decision, public_reason, review_notes } });
      toast(decision === 'approved' ? 'Approved. The flag is now visible on the map, labelled Community-contributed.' : 'Rejected. The flag will not appear publicly.');
      onChange && onChange();
      draw();
    } catch (e) { toast(e.message); b.disabled = false; }
  }));
  $$('[data-view]', ov).forEach((b) => (b.onclick = () => { close(); location.hash = '#/loc/' + b.dataset.view; }));
}

function card(s) {
  const pending = s.status === 'pending';
  return `<article class="rv-card" data-id="${esc(s.id)}">
    <div class="rv-flag">${s.preview_svg.replace('width="300" height="200"', 'width="100%" height="auto"')}<div class="src-mini" style="margin-top:6px">${esc(s.id)}</div></div>
    <div>
      <div class="p-kicker">${esc(s.level)} · ${esc(s.country)}</div>
      <h3>${esc(s.location_name)}</h3>
      <div class="rv-meta">“${esc(s.title)}” · submitted by <b>${esc(s.submitted_by)}</b> · ${esc(fmtDate(s.created_at.slice(0, 10)))}</div>
      <p><b>Description.</b> ${esc(s.description)}</p>
      ${s.inspiration ? `<p><b>Inspiration.</b> ${esc(s.inspiration)}</p>` : ''}
      ${!pending ? `<p class="src-mini">Reviewed by ${esc(s.reviewed_by || '—')} on ${esc(fmtDate(s.reviewed_at?.slice(0, 10)))}${s.public_reason ? ` · Public reason: “${esc(s.public_reason)}”` : ''}${s.review_notes ? ` · Internal: “${esc(s.review_notes)}”` : ''}</p>` : ''}
      <button class="btn" data-view="${esc(s.location_id)}">Show location on map</button>
    </div>
    <div class="rv-act">
      <label>Public reason (shown to the submitter)</label><textarea name="public" placeholder="e.g. Clear, distinctive design with documented symbolism.">${esc(s.public_reason || '')}</textarea>
      <label>Internal notes (reviewers only)</label><textarea name="internal" placeholder="Checked: no copyrighted emblems.">${esc(s.review_notes || '')}</textarea>
      <div class="row">${s.status !== 'approved' ? '<button class="btn btn-ok" data-decide="approved">Approve</button>' : ''}${s.status !== 'rejected' ? '<button class="btn btn-danger" data-decide="rejected">Reject</button>' : ''}</div>
    </div>
  </article>`;
}
