const $ = id => document.getElementById(id);
const DEFAULT = { minGap: 180, hourCap: 5, dayCap: 20, startTime: "08:00", endTime: "17:30", weekdays: true };
let S = { queue: [], openedLog: [], suppressed: [], rules: { ...DEFAULT }, paused: true, currentId: null, nextAllowedAt: 0 };
const now = () => Date.now();
const digits = v => String(v ?? "").replace(/\D/g, "");
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
const norm = v => String(v ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
function phone(v) {
  let p = digits(v);
  if (p.startsWith("00")) p = p.slice(2);
  if (p.length === 10 || p.length === 11) p = "55" + p;
  return /^55\d{10,11}$/.test(p) ? p : null;
}
function yes(v) { return ["sim","s","true","1","yes","optin","opt-in","autorizado"].includes(String(v ?? "").trim().toLowerCase()); }
async function load() {
  const x = await chrome.storage.local.get("nacionalSender");
  if (x.nacionalSender) S = { ...S, ...x.nacionalSender, rules: { ...DEFAULT, ...x.nacionalSender.rules } };
  fill(); render();
}
async function save() { await chrome.storage.local.set({ nacionalSender: S }); render(); }
function fill() {
  for (const k of Object.keys(DEFAULT)) {
    const e = $(k); if (!e) continue;
    if (e.type === "checkbox") e.checked = !!S.rules[k]; else e.value = S.rules[k];
  }
}
function readRules() {
  return { minGap:+$("minGap").value, hourCap:+$("hourCap").value, dayCap:+$("dayCap").value, startTime:$("startTime").value, endTime:$("endTime").value, weekdays:$("weekdays").checked };
}
function valid(r) {
  return Number.isInteger(r.minGap) && r.minGap >= 60 && r.minGap <= 3600 &&
    Number.isInteger(r.hourCap) && r.hourCap >= 1 && r.hourCap <= 20 &&
    Number.isInteger(r.dayCap) && r.dayCap >= 1 && r.dayCap <= 50 &&
    r.hourCap <= r.dayCap && /^\d{2}:\d{2}$/.test(r.startTime) &&
    /^\d{2}:\d{2}$/.test(r.endTime) && r.startTime < r.endTime;
}
function counts() {
  const d = new Date(), dayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(), hourStart = now() - 3600000;
  S.openedLog = S.openedLog.filter(x => x.time >= dayStart - 86400000);
  return { day:S.openedLog.filter(x => x.time >= dayStart).length, hour:S.openedLog.filter(x => x.time >= hourStart).length };
}
function waitMs() { return Math.max(0, (S.nextAllowedAt || 0) - now()); }
function inWindow() {
  const d = new Date(), day = d.getDay(), mins = d.getHours()*60 + d.getMinutes();
  const [sh,sm] = S.rules.startTime.split(":").map(Number), [eh,em] = S.rules.endTime.split(":").map(Number);
  return (!S.rules.weekdays || (day >= 1 && day <= 5)) && mins >= sh*60+sm && mins < eh*60+em;
}
function eligible(c) { return c.consent === true && c.status === "pending" && !S.suppressed.includes(c.phone); }
function render() {
  const cts = counts(), cur = S.queue.find(c => c.id === S.currentId);
  $("status").textContent = S.paused ? "PAUSADO" : "FILA ATIVA";
  $("pending").textContent = S.queue.filter(eligible).length;
  $("opened").textContent = S.openedLog.length;
  $("blocked").textContent = S.queue.filter(c => !c.consent || S.suppressed.includes(c.phone) || c.status === "blocked").length;
  $("wait").textContent = waitMs() ? Math.ceil(waitMs()/1000)+"s" : (cts.hour >= S.rules.hourCap ? "Limite/h" : cts.day >= S.rules.dayCap ? "Limite/dia" : "Livre");
  $("toggle").textContent = S.paused ? "Ativar fila" : "Pausar fila";
  $("list").innerHTML = S.queue.length ? S.queue.slice(0,80).map(c => '<div class="entry"><span><b>'+esc(c.name || "Contato")+'</b><br><small>'+esc(c.phone)+'</small></span><small>'+(!c.consent ? "Sem autorização" : S.suppressed.includes(c.phone) ? "Bloqueado" : c.status === "sent" ? "Marcado enviado" : c.status === "opened" ? "Conversa aberta" : c.status === "skipped" ? "Pulado" : "Pendente")+'</small></div>').join("") : "Nenhum contato carregado.";
  $("current").textContent = cur ? "Contato atual: "+(cur.name || cur.phone)+". Confira o destinatário e envie manualmente no WhatsApp; depois marque como enviado." : "A fila começa pausada. Revise os contatos e ative quando estiver pronto.";
  $("mark").disabled = !cur || cur.status !== "opened"; $("skip").disabled = !cur || cur.status !== "opened";
  $("blocks").textContent = S.suppressed.length ? S.suppressed.join(", ") : "Nenhum número bloqueado.";
}
function csvRows(input) {
  const rows=[]; let row=[], value="", quoted=false;
  for (let i=0;i<input.length;i++) {
    const ch=input[i];
    if (ch === '"') { if (quoted && input[i+1] === '"') { value+='"'; i++; } else quoted=!quoted; }
    else if ((ch === "," || ch === ";") && !quoted) { row.push(value.trim()); value=""; }
    else if (ch === "\n" && !quoted) { row.push(value.trim()); rows.push(row); row=[]; value=""; }
    else if (ch !== "\r") value+=ch;
  }
  row.push(value.trim()); if (row.some(Boolean)) rows.push(row); return rows;
}
function rowsToContacts(rows) {
  if (!rows.length) throw Error("Arquivo vazio.");
  const headers=rows[0].map(norm), idx=names=>headers.findIndex(x=>names.includes(x));
  const pi=idx(["telefone","celular","whatsapp","phone","mobile","numero","contato"]);
  const ni=idx(["nome","name","cliente","empresa"]), mi=idx(["mensagem","message","texto"]);
  const ci=idx(["consentimento","consent","optin","autorizacao"]);
  if (pi<0 || mi<0 || ci<0) throw Error("A planilha precisa das colunas telefone, mensagem e consentimento.");
  const existing=new Set(S.queue.map(c=>c.phone)); let added=0, skipped=0; const out=[];
  for (const r of rows.slice(1)) {
    const p=phone(r[pi]), consent=yes(r[ci]), msg=String(r[mi] ?? "").trim();
    if (!p || !msg || existing.has(p) || S.suppressed.includes(p)) { skipped++; continue; }
    existing.add(p); out.push({ id:crypto.randomUUID(), phone:p, name:ni>=0?String(r[ni] ?? ""):"", message:msg, consent, status:consent?"pending":"blocked" }); added++;
  }
  return { out, added, skipped };
}
$("import").onclick = async () => {
  try {
    const f=$("file").files[0]; if (!f) throw Error("Selecione um arquivo Excel ou CSV.");
    let rows;
    if (/\.xlsx?$/i.test(f.name)) {
      if (!window.XLSX) throw Error("Biblioteca Excel não carregada.");
      const wb=XLSX.read(await f.arrayBuffer(), {type:"array"});
      rows=XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], {header:1, defval:"", raw:false});
    } else rows=csvRows(await f.text());
    const result=rowsToContacts(rows); S.queue.push(...result.out);
    $("importMsg").textContent=result.added+" adicionados; "+result.skipped+" ignorados por duplicidade, dados inválidos ou supressão. Contatos sem autorização ficam bloqueados.";
    await save();
  } catch(e) { $("importMsg").textContent=e.message; }
};
$("saveRules").onclick = async () => {
  const r=readRules(); if (!valid(r)) { alert("Regras inválidas. Confira os intervalos, limites e horários."); return; }
  S.rules=r; await save(); alert("Regras salvas.");
};
$("toggle").onclick = async () => { S.paused=!S.paused; await save(); };
$("next").onclick = async () => {
  if (S.paused) { alert("Ative a fila primeiro."); return; }
  if (!inWindow()) { alert("Fora do horário operacional configurado."); return; }
  const cts=counts();
  if (cts.hour>=S.rules.hourCap || cts.day>=S.rules.dayCap) { alert("Limite operacional configurado atingido."); return; }
  if (waitMs()>0) { alert("Aguarde "+Math.ceil(waitMs()/1000)+" segundos antes de abrir outra conversa."); return; }
  const contact=S.queue.find(eligible); if (!contact) { alert("Não há contatos pendentes com autorização positiva."); return; }
  const msg=contact.message.replace(/\{nome\}/gi, contact.name || "").replace(/\{telefone\}/gi, contact.phone);
  const opened=window.open("about:blank", "_blank");
  if (!opened) { alert("O navegador bloqueou a nova aba. Permita pop-ups para esta extensão e tente novamente."); return; }
  contact.status="opened"; contact.openedAt=now(); S.currentId=contact.id;
  S.openedLog.push({phone:contact.phone,time:now(),id:contact.id});
  S.nextAllowedAt=now()+S.rules.minGap*1000;
  await save();
  opened.location.href="https://wa.me/"+contact.phone+"?text="+encodeURIComponent(msg);
};
$("mark").onclick = async () => { const c=S.queue.find(x=>x.id===S.currentId); if (!c) return; c.status="sent"; c.sentAt=now(); S.currentId=null; await save(); };
$("skip").onclick = async () => { const c=S.queue.find(x=>x.id===S.currentId); if (c) c.status="skipped"; S.currentId=null; await save(); };
$("block").onclick = async () => {
  const p=phone($("blockPhone").value); if (!p) { alert("Informe um telefone válido com DDD."); return; }
  if (!S.suppressed.includes(p)) S.suppressed.push(p);
  for (const c of S.queue) if (c.phone===p) c.status="blocked";
  $("blockPhone").value=""; await save();
};
load();
setInterval(render,1000);
