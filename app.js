(() => {
'use strict';
const E=window.Successor, $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ico=(key,size=18)=>'<svg width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+ICONS[key]+'</svg>';
const btn=(action,label,cls='secondary',i='')=>'<button class="'+cls+'" data-do="'+action+'" data-i="'+i+'">'+label+'</button>';
const pct=(a,b)=>Math.round(100*a/b)+'%';
const track=(a,b,style='')=>'<div class="track '+style+'"><i style="width:'+pct(a,b)+'"></i></div>';
const badge=(text,style='')=>'<span class="badge '+style+'">'+text+'</span>';
const callout=(icon,text)=>'<div class="info-line">'+ico(icon)+'<div>'+text+'</div></div>';
const field=k=>esc(E.title(k));
const sum=nums=>nums.reduce((a,b)=>a+b,0);
const nav=[['home','Orbit','Simulate'],['lab','ScanSearch','Discover'],['practice','GraduationCap','Practice'],['book','BookOpen','Playbook']];
let project,tasks,rows,notes,simulated=false,screen='home',focus=0,signal=0,quiz=null,demo=-1,toastTimer;
const Custom={name:'Your expert',role:'Imported decisions',initials:'CSV',tasks:[]};
const orbit=window.memoryOrbit($('stage'));
function notify(text){
  $('toast').hidden=false;$('toast').textContent=text;clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>$('toast').hidden=true,3100);
}
function load(id,data){
  const profile=E.profiles[id]||Custom;
  const input=data||E.sample(profile);
  const results=E.analyze(input);
  project=profile;rows=input;tasks=results;
  notes={};simulated=false;focus=signal=0;quiz=null;
  if(project!==Custom){
    try{
      const stored=JSON.parse(localStorage.getItem('successor-v1-'+project.initials)||'{}');
      tasks.forEach((t,i)=>{
        const n=stored?.[i];
        if(n && typeof n.note==='string' && t.candidates.some(m=>m.key===n.key))notes[i]={key:n.key,note:n.note.slice(0,500)};
      });
    }catch{}
  }
  orbit.reset();
}
function persist(){
  if(project===Custom)return true;
  try{localStorage.setItem('successor-v1-'+project.initials,JSON.stringify(notes));return true}
  catch{return false}
}
function candidates(t){
  return t.candidates.filter(c=>new Set(t.training.map(r=>r[c.key])).size>1);
}
const selected=(t,i)=>t.candidates.find(c=>c.key===notes[i]?.key);
const shownModel=(t,i)=>demo===3 && t.best ? t.best : selected(t,i)||t.base;
const promptOf=i=>project.tasks[i]?.[1]||tasks[i].name;
const improvement=(i,m)=>{
  const t=tasks[i];
  if(!m)return 'Request another example before changing this workflow.';
  if(m.key===t.best?.key && project.tasks[i])return project.tasks[i][7];
  return 'Check whether “'+E.title(m.key)+'” is available before the decision. If confirmed, display it on the '+t.name.toLowerCase()+' screen.';
};
const taskIcon=i=>project===E.profiles[0]?['Truck','Package','Clock3'][i]:project===E.profiles[1]?['Activity','Server','Network'][i]:['Headphones','Layers','MessageSquareText'][i%3];
function metrics(){
  const total=sum(tasks.map(t=>t.test.length)),baseline=sum(tasks.map(t=>t.base.hits));
  const hits=sum(tasks.map((t,i)=>shownModel(t,i).hits));
  const gaps=tasks.filter((t,i)=>t.best && !notes[i] && demo!==3).length;
  return {total,hits,gaps,baseline};
}
function navigate(next,scroll=true){
  screen=next;
  $('nav').innerHTML=nav.map(([k,icon,label])=>'<button data-do="nav" data-i="'+k+'" '+(k===screen?'aria-current="page"':'')+'>'+ico(icon,17)+label+'</button>').join('');
  $('home').hidden=next!=='home';$('workspace').hidden=next==='home';
  $('source').textContent=(project===Custom?'Imported data · This session only':'Fictional cases · Runs on your device');
  if(next==='home')home();
  else if(next==='lab')lab();
  else if(next==='practice')practice();
  else playbook();
  if(scroll)window.scrollTo({top:0,behavior:'instant'});
}
function profileButton(){
  return btn('profiles','<span class="avatar">'+project.initials+'</span><b>'+esc(project.name)+'</b><span>'+esc(project.role)+'</span>'+ico('ChevronDown',15),'profile');
}
function controls(){
  $('pause').innerHTML=ico(orbit.paused?'Play':'Pause',15);
  $('pause').title=orbit.paused?'Play motion':'Pause motion';
  $('pause').setAttribute('aria-label',$('pause').title);
  $('expand').innerHTML=ico(document.body.classList.contains('expanded')?'Minimize':'Maximize',15);
  $('expand').title=document.body.classList.contains('expanded')?'Close expanded map':'Expand map';
  $('expand').setAttribute('aria-label',$('expand').title);
}
function stat(icon,label,num,detail,style=''){
  return '<div class="stat"><span class="glyph '+style+'">'+ico(icon,22)+'</span><div class="stat-text"><label>'+label+'</label><div class="num">'+num+'</div><p>'+detail+'</p></div></div>';
}
function home(){
  const {total,hits,gaps,baseline}=metrics(),person=project===Custom?'them':project.name.split(' ')[0];
  let title=project===Custom?'Explore your<br><em>handover.</em>':'What leaves<br>with <em>'+person+'?</em>';
  let sub=project===Custom?'Replay your decision history to see what a new teammate might miss.':'Try a sample handover. See what a teammate might miss, compare sample cases, and save what matters.';
  let actions=btn('simulate','Simulate departure '+ico('ArrowUpRight',19),'primary')+btn('demo','<i>'+ico('Play',15)+'</i>Guided demo','demo-btn');
  if(simulated){
    const misses=total-hits;
    title=misses?(misses>99?'At risk<br><em>'+misses+' cases.</em>':misses+(misses===1?' decision':' decisions')+'<br><em>at risk.</em>'):'All decisions<br><em>matched.</em>';
    sub=(project===Custom?'Using your imported history, the model matched ':'With '+person+' away, the model matched ')+hits+' of '+total+' held-out decisions using the visible details'+(Object.keys(notes).length?' and your saved rules':'')+'.';
    actions=btn('lab','Investigate gaps '+ico('ArrowRight'),'primary')+btn('reset','Replay '+ico('RotateCcw',15),'demo-btn');
  }
  if(demo===2){
    const id=tasks.findIndex(t=>t.best),t=tasks[id];
    title=t?'One missing<br><em>detail.</em>':'Review the<br><em>evidence.</em>';
    sub=t?'For '+t.name.toLowerCase()+', checking “'+E.title(t.best.key)+'” changes agreement from '+pct(t.base.hits,t.test.length)+' to '+pct(t.best.hits,t.test.length)+'.':'The model needs more evidence to find a reliable split.';
  }
  if(demo===3){
    title='Knowledge<br><em>transferred.</em>';
    sub='Previewing the strongest signals on the holdout set. Agreement moves from '+pct(baseline,total)+' to '+pct(hits,total)+'. Check the exceptions with the expert.';
  }
  $('intro').innerHTML='<div class="scenario-picker"><span class="category">'+(project===Custom?'Your data':'Sample scenario')+'</span>'+profileButton()+'</div><h1 class="appear" tabindex="-1">'+title+'</h1><p class="appear">'+esc(sub)+'</p><div class="hero-actions appear">'+(demo<0?actions:btn('end-demo','Exit demo '+ico('X',15),'secondary'))+'</div>';
  $('journey').innerHTML=[
    ['home','Simulate','Replay decisions without the expert'],
    ['lab','Discover','Compare which details matter'],
    ['book','Playbook','Save or export reviewed rules'],
    ['practice','Practice','Try the decisions yourself']
  ].map(([id,title,detail],i)=>btn('journey','<span class="journey-number" aria-hidden="true">'+(i+1)+'</span><span><strong>'+title+'</strong><small>'+detail+'</small></span>', 'journey-step',id)).join('');
  $('tags').innerHTML=tasks.slice(0,3).map((t,i)=>btn('inspect',ico(taskIcon(i),16)+'<span>'+esc(demo===2&&t.best?E.title(t.best.key):t.name)+'</span><i></i>','tag',i)).join('');
  $('overview').innerHTML=stat('Layers','Past decisions',rows.length,'Across '+tasks.length+' workflows')+
    stat('ScanLine','Decision match',pct(hits,total),hits+' of '+total+' held-out cases','mint')+
    stat('GitFork','Open gaps',String(gaps).padStart(2,'0'),'Workflows with a missing clue','warm');
  $('breakdown').innerHTML='<div class="panel-head"><h2>Decision breakdown</h2>'+btn('lab','Explore signals '+ico('ArrowRight',16),'link')+'</div><div class="cases">'+tasks.map((t,i)=>{
    const m=shownModel(t,i);
    return btn('inspect','<div class="sides"><span class="glyph">'+ico(taskIcon(i),21)+'</span>'+badge(notes[i]?'In playbook':t.best?'Signal found':'Review',notes[i]?'green':'')+'</div><div><h3>'+esc(t.name)+'</h3><p>'+esc(project===Custom?t.training.length+' training cases':promptOf(i))+'</p></div>'+track(m.hits,t.test.length)+'<div class="sides"><span class="tiny">'+m.hits+' of '+t.test.length+' decisions matched</span>'+ico('ArrowUpRight',16)+'</div>','case',i);
  }).join('')+'</div>';
  const burst=demo===2?.42:demo===3?0:simulated?Math.min(1,.25+1.45*(1-hits/total)):0;
  orbit.set(burst);controls();
}
function head(eyebrow,title,sub,action=''){
  return '<div class="page-head"><div class="sides"><span class="eyebrow">'+eyebrow+'</span>'+action+'</div><h1 tabindex="-1">'+title+'</h1><p>'+sub+'</p></div>';
}
function ruleText(rule){
  return rule.path.length?rule.path.map(([k,v])=>E.title(k)+' = '+v).join(' and '):'All cases';
}
function ruleHTML(m){
  return m.rules.map(r=>'<div class="rule-line"><span>'+esc(ruleText(r))+'</span>'+ico('ArrowRight',16)+'<strong>'+esc(r.action)+'</strong><small>'+r.hits+'/'+r.n+' training matches</small></div>').join('');
}
function meter(label,m,t){
  return '<div class="mini"><div class="tiny">'+label+'</div><div class="value">'+pct(m.hits,t.test.length)+'</div>'+track(m.hits,t.test.length)+'<div class="tiny">'+m.hits+' / '+t.test.length+' held-out matches</div></div>';
}
function lab(){
  const t=tasks[focus],list=candidates(t),m=list[signal]||t.base;
  const pair=m.key ? E.compareCases(t.training,t.visible,m.key) : [];
  const saved=selected(t,focus)===m;
  const canSave=m.key && m.cv>t.base.cv && m.rules.some(r=>r.path.some(([k])=>k===m.key));
  const example=pair.length?'<h3 class="mt mb">Same screen, different decisions</h3><p class="mb">'+(t.visible.map(k=>field(k)+' · '+esc(pair[0][k])).join(' / ')||'No other fields were visible.')+'</p><div class="comparison">'+pair.map((r,i)=>'<div class="mini"><span class="tiny">Case '+(i?'B':'A')+' · '+field(m.key)+'</span><div class="heading"><strong>'+esc(r[m.key])+'</strong></div>'+ico('ArrowDown',15)+'<p>'+esc(r.action)+'</p></div>').join('')+'</div>':'';
  const question=pair.length?'When '+E.title(m.key).toLowerCase()+' changed from “'+pair[0][m.key]+'” to “'+pair[1][m.key]+'”, what made you choose a different action?':'Which missing detail should a new teammate check first?';
  const misses=t.test.filter(r=>E.predict(m.tree,r)!==r.action);
  $('workspace').innerHTML=head('01 / Decision discovery','Find the hidden signal.','Compare one extra detail at a time. The model ranks them on earlier cases, then reports agreement on the last quarter.',profileButton())+
  '<div class="split"><div class="stack task-list"><span class="category">Choose a workflow</span>'+tasks.map((s,i)=>btn('inspect','<span><strong>'+esc(s.name)+'</strong><small>'+s.test.length+' test cases</small></span>'+ico(i===focus?'ChevronRight':notes[i]?'CircleCheck':'CircleDashed',19),'option '+(focus===i?'active':''),i)).join('')+'</div>'+
  '<div class="panel appear"><div class="sides"><h2>'+esc(t.name)+'</h2>'+badge(t.training.length+' training cases')+'</div><p>'+esc(promptOf(focus))+'</p>'+
  '<div class="stack sm mt mb">'+list.map((s,i)=>'<button class="choice '+(s===m?'active':'')+'" aria-pressed="'+(s===m)+'" data-do="signal" data-i="'+i+'"><span><strong>'+field(s.key)+'</strong><small>'+pct(s.cv,t.training.length)+' cross-validation match</small></span>'+(s===t.best?badge('Top signal','green'):ico(s===m?'CircleCheck':'ChevronRight',17))+'</button>').join('')+'</div>'+
  '<div class="comparison">'+meter('Visible fields only',t.base,t)+meter(m.key?'With '+field(m.key):'No variable signal',m,t)+'</div>'+
  example+'<div class="mt">'+callout('MessageSquareText','<strong>Ask the expert</strong><br>'+esc(question))+'</div>'+
  '<details '+(canSave?'open':'')+'><summary>Learned decision rules</summary>'+ruleHTML(m)+'</details>'+
  (misses.length?'<details><summary>Review '+misses.length+' mismatched '+(misses.length===1?'decision':'decisions')+'</summary>'+misses.map(r=>'<div class="mini mb"><div class="tiny">'+[...t.visible,...(m.key?[m.key]:[])].map(k=>field(k)+' · '+esc(r[k])).join(' / ')+'</div><div class="mini-row"><span>Model</span>'+esc(E.predict(m.tree,r))+'</div><div class="mini-row"><span>Expert</span>'+esc(r.action)+'</div></div>').join('')+'</details>':'')+
  '<hr class="divider">'+(canSave?'<label for="note">Expert note <span class="tiny"> · Optional</span></label><textarea id="note" maxlength="500" placeholder="Add the reason or an exception…">'+esc(saved?notes[focus].note:'')+'</textarea><div class="mt row">'+btn('save',(saved?'Update playbook':'Save to playbook')+ico('ArrowRight'),'primary')+btn('book','View playbook','link')+'</div>':callout('CircleAlert','This field did not improve cross-validation agreement. Try another signal or collect more cases.'))+
  '</div></div>';
}
function save(){
  const t=tasks[focus],m=candidates(t)[signal];
  if(!m||!$('note'))return;
  notes[focus]={key:m.key,note:$('note').value.trim()};
  const ok=persist();
  quiz=null;navigate('book');notify(ok?'Rule saved to playbook':'Saved for this session only');
}
function playbook(){
  const {total,hits,baseline}=metrics(),count=Object.keys(notes).length;
  $('workspace').innerHTML=head('03 / Handover notes','Your playbook.','Keep the rules you reviewed, along with exceptions and suggestions for improving the screen.',profileButton())+
  '<div class="panel-head"><div class="row">'+badge(count+' of '+tasks.length+' workflows saved','green')+badge('Match · '+pct(baseline,total)+' → '+pct(hits,total))+'</div>'+
  '<div class="row">'+btn('export',ico('Download',17)+'Export report')+btn('brief','Draft handover','secondary')+btn('practice','Start training '+ico('ArrowRight'),'primary')+'</div></div>'+
  '<div class="stack">'+tasks.map((t,i)=>{
    const m=selected(t,i);
    return '<div class="panel"><div class="sides"><h2>'+esc(t.name)+'</h2>'+btn('edit',m?'Edit rule '+ico('Pencil',16):'Investigate '+ico('ArrowRight',16),'link',i)+'</div>'+
    (m?'<p class="mb">'+field(m.key)+' · '+m.hits+' of '+t.test.length+' held-out matches</p>'+ruleHTML(m)+(notes[i].note?'<blockquote class="mt">'+esc(notes[i].note)+'</blockquote>':'')+
    '<div class="mt">'+callout('Lightbulb',esc(improvement(i,m)))+'</div><div class="mt">'+btn('remove','Remove rule','link',i)+'</div>':'<p>'+(t.best?'Review the suggested signal before adding it.':'No reliable improvement found. Ask an expert for more examples.')+'</p>')+'</div>';
  }).join('')+'</div><p class="tiny mt">'+(project===Custom?'Imported cases and notes stay in this tab until you switch datasets or reload. Export to keep a copy.':'Sample playbooks are saved in this browser when storage is available.')+'</p>';
}

function shuffle(a){
  for(let i=a.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));
    [a[i],a[j]]=[a[j],a[i]];
  }
  return a;
}
function startQuiz(){
  const pools=tasks.map(t=>shuffle(t.training.slice())),cases=[];
  while(cases.length<6 && pools.some(p=>p.length)){
    for(const i of shuffle(tasks.map((_,i)=>i))){
      if(pools[i].length)cases.push({i,row:pools[i].pop()});
      if(cases.length===6)break;
    }
  }
  quiz={cases,step:0,answers:[],score:0};practice();
}
function practice(){
  const q=quiz,done=q && q.step===q.cases.length;
  let body='';
  if(!q){
    body='<div class="panel"><span class="glyph">'+ico('GraduationCap',24)+'</span><h2 class="mt">Take over the next shift</h2><p>Make up to six decisions using the visible fields and your saved clues. After each choice, compare your call with the recorded action. Practice uses earlier cases, not the later cases used to check the model.</p><div class="mt mb">'+callout('BookOpen',Object.keys(notes).length+' of '+tasks.length+' workflow rules saved. '+(Object.keys(notes).length?'Your playbook clues will appear automatically.':'Try a baseline round, then save a rule and compare.'))+'</div><div class="row">'+btn('start','Begin round '+ico('ArrowRight'),'primary')+btn('lab','Discover signals','link')+'</div></div>';
  }else if(done){
    body='<div class="panel appear"><span class="eyebrow">Round complete</span><div class="score gradient">'+q.score+' / '+q.cases.length+'</div><h2>Decisions matched</h2><p class="mb">These results compare your choices with recorded actions. A disagreement may point to a missing detail.</p>'+
      q.cases.map(({i,row},j)=>'<div class="rule-line">'+ico(q.answers[j]===row.action?'CircleCheck':'CircleAlert')+'<span>'+esc(tasks[i].name)+'</span><small>'+esc(q.answers[j])+(q.answers[j]===row.action?' ✓':' → '+esc(row.action))+'</small></div>').join('')+'<div class="row mt">'+btn('start','New round '+ico('RotateCcw',16),'primary')+btn('lab','Review signals','secondary')+'</div></div>';
  }else{
    const {i,row}=q.cases[q.step],t=tasks[i],m=selected(t,i),chosen=q.answers[q.step],correct=chosen===row.action;
    const fields=t.visible.concat(m?[m.key]:[]);
    body='<div class="panel appear"><div class="sides">'+badge('Case '+(q.step+1)+' of '+q.cases.length)+'<span class="tiny">'+q.score+' matched</span></div>'+track(q.step+(chosen?1:0),q.cases.length)+
      '<div class="category mt">'+esc(t.name)+'</div><h2 class="question">'+esc(promptOf(i))+'</h2><div class="mini mb">'+(fields.length?fields.map(k=>'<div class="mini-row"><span>'+field(k)+'</span><strong>'+esc(row[k])+'</strong></div>').join(''):'There are no visible fields in this case.')+
      (m&&notes[i].note?'<blockquote>'+esc(notes[i].note)+'</blockquote>':'')+'</div><div class="stack sm">'+t.actions.map((a,j)=>'<button data-do="answer" data-i="'+j+'" class="answer '+(chosen?(a===row.action?'correct':a===chosen?'wrong':''):'')+'" '+(chosen?'disabled':'')+'><span class="tiny">'+String.fromCharCode(65+j)+'</span>'+esc(a)+(chosen&&a===row.action?ico('CircleCheck'):chosen===a?ico('X'):'')+'</button>').join('')+'</div>'+
      (chosen?'<div class="mt">'+callout(correct?'CircleCheck':'CircleAlert','<strong>'+(correct?'Matched the expert':'The expert chose “'+esc(row.action)+'”')+'</strong><br>'+(t.best?field(t.best.key)+' · '+esc(row[t.best.key])+' · '+(E.predict(t.best.tree,row)===row.action?'Follows the suggested rule.':'This case is an exception to the suggested rule.'):'Ask the expert which detail mattered here.'))+'</div><div class="mt">'+btn('next',(q.step===q.cases.length-1?'View results':'Next case')+ico('ArrowRight'),'primary')+'</div>':'')+'</div>';
  }
  $('workspace').innerHTML='<div class="training">'+head('02 / Successor training','Practice the handover.','',q&&!done?btn('stop-quiz','End round '+ico('X',15),'link'):profileButton())+body+'</div>';
}
function modal(title,body){
  $('sheet').innerHTML='<div class="sides"><h2 id="dialogTitle">'+title+'</h2><button class="icon-btn" data-do="close" aria-label="Close">'+ico('X',21)+'</button></div>'+body;
  if(!$('sheet').open)$('sheet').showModal();
}
function profiles(){
  modal('Choose a handover','<p class="mb">Explore a fictional role or import your own decision history.</p><div class="stack sm">'+E.profiles.map((p,i)=>btn('profile','<span class="avatar">'+p.initials+'</span><span><strong>'+p.name+'</strong><small>'+p.role+'</small></span>'+ico(p===project?'CircleCheck':'ChevronRight'),'option '+(p===project?'active':''),i)).join('')+btn('import',ico('FileUp')+'Import a CSV')+'</div>'+(project===Custom?'<p class="tiny mt">Switching datasets clears imported data and notes. Export your report first.</p>':''));
}
function help(){
  modal('How it works','<p>Successor looks for information a new teammate might miss. All analysis runs in this browser.</p>'+
  '<h3>1. Simulate a departure</h3><p>Hide every optional clue. A small decision tree tries to match earlier expert actions using only visible fields and the workflow.</p>'+
  '<h3>2. Compare signals</h3><p>The first 75% of each workflow train the model. Three-fold cross-validation ranks one extra field at a time. The last 25% measure agreement. Unseen values use the majority action at the matching branch.</p>'+
  '<h3>3. Review and teach</h3><p>Compare cases, ask the expert about exceptions and save the useful rules. Test yourself in Training. Export your notes from Playbook.</p>'+
  '<h3>What the numbers mean</h3><p>An open gap is an unsaved workflow with a candidate that improves cross-validation. Mismatches are prompts for review. Agreement does not prove correctness or predict employee performance. The 3D knot illustrates how much context is missing.</p><div class="mt">'+btn('close','Got it','primary')+'</div>');
}
function importer(){
  modal('Import a file','<p>Choose a UTF-8 CSV export from Excel, Sheets, or your CRM. You can check a lead list or use a decision log to simulate a handover.</p>'+
    '<p class="mt">Before opening a file, remove names, emails, phone numbers, IDs and sensitive notes. Use only records you are allowed to process.</p>'+
    '<div class="row mt mb">'+btn('choose',ico('FileUp')+'Choose CSV','primary')+btn('template',ico('Download',15)+'Sample CSV','link')+'</div>'+
    '<input type="file" id="csvFile" hidden accept=".csv,.tsv,text/csv,text/tab-separated-values"><p role="alert" id="error" class="orange"></p>'+
    callout('LockKeyhole','No upload or account needed. Imported records stay in this tab. Max: 5,000 rows, 16 columns, 2 MB.'));
  $('csvFile').onchange=async e=>{
    const input=e.target,file=input.files[0];
    if(!file)return;
    try{
      if(file.size>2000000)throw Error('Keep the file under 2 MB.');
      const table=E.importTable(await file.text());
      if(!input.isConnected||!$('sheet').open)return;
      reviewImport(table);
    }catch(err){if(input.isConnected&&$('sheet').open)$('error').textContent=err.message;input.value='';}
  };
}
function reviewImport(table){
  const scores=E.quality(table),defaults=E.mappingDefaults(table.headers);
  const choices=[['','Skip column'],['task','Workflow'],['action','Recorded decision'],['shown','Already visible'],['check','Extra detail to compare']];
  const canStart=defaults.includes('action')&&defaults.includes('check');
  const counts=[['Rows',scores.total],['Rows with blanks',scores.incomplete],['Repeated rows',scores.repeated]];
  const stats='<div class="import-stats mt mb">'+counts.map(([name,n])=>'<div class="mini"><strong>'+n+'</strong><small>'+name+'</small></div>').join('')+'</div>';
  const breakdown='<details><summary>See missing cells by column</summary>'+scores.columns.map(c=>'<div class="mini-row"><span>'+esc(c.name)+'</span><strong>'+c.missing+' missing</strong></div>').join('')+'</details>';
  const openSimulator='<div class="mt"><button class="primary" type="button" id="runImport">Open in simulator</button></div><p role="alert" id="mappingError" class="orange"></p>';
  const mapping='<details id="importMapping"><summary>'+(canStart?'Review or change columns':'Use a decision log')+'</summary>'+
    '<p class="mb">Choose one recorded decision and at least one extra detail. Use only information known before the decision. Leave Workflow blank to treat the file as one workflow.</p>'+
    '<div class="import-fields">'+table.headers.map((name,i)=>'<label><span>'+esc(name)+'</span><select data-map="'+i+'">'+choices.map(([key,label])=>'<option value="'+key+'" '+(key===defaults[i]?'selected':'')+'>'+label+'</option>').join('')+'</select></label>').join('')+'</div>'+
    '<p class="mt tiny">Keep decisions oldest first. Each workflow needs at least 12 cases and 2–8 different decisions. Missing context fields are marked Unknown.</p>'+
    (canStart?'':openSimulator)+'</details>';
  modal('Review your file','<p>Here’s your file check. Repeated rows are identical records, not proof that two leads are the same. Nothing was removed.</p>'+stats+breakdown+
    '<div class="row mt"><button class="secondary" type="button" id="qualityReport">'+ico('Download',16)+'Download file check</button>'+btn('import','Choose another file','link')+'</div>'+
    '<hr class="divider"><p>'+(canStart?'We found a recorded decision and an extra detail. Use these columns to open the simulator, or review them below.':'A plain lead list can be checked without decisions. To learn a handover, use a file that records what someone actually decided.')+'</p>'+
    (canStart?openSimulator:'')+mapping);
  $('dialogTitle').tabIndex=-1;
  $('dialogTitle').focus();
  $('qualityReport').onclick=()=>{
    const report=['SUCCESSOR AI / FILE CHECK','Developer: Nayan Nemade','','Rows: '+scores.total,'Rows with blanks: '+scores.incomplete,'Exact repeat rows after the first occurrence: '+scores.repeated,'','Missing cells by column',...scores.columns.map(c=>c.name+': '+c.missing),'','No records were deleted. This report contains counts, not lead values, predictions or scores.'];
    download('Successor-File-Check.txt',report.join('\r\n'),'text/plain;charset=utf-8');
  };
  $('runImport').onclick=()=>{
    try{
      const roles=[...$('sheet').querySelectorAll('[data-map]')].map(select=>select.value);
      const dataset=E.mapDecisions(table,roles);
      load(-1,dataset);
      $('sheet').close();
      navigate('home');
      $('intro').querySelector('h1')?.focus({preventScroll:true});
      notify('Imported '+dataset.length+' decisions');
    }catch(err){$('mappingError').textContent=err.message+' You can still download the file check.';}
  };
}
function download(name,text,type){
  const url=URL.createObjectURL(new Blob([text],{type}));
  const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),4000);
}
function draftBrief(){
  const findings=tasks.map(E.evidence);
  const n=findings.filter(r=>r.status==='candidate').length;
  modal('Draft handover brief','<p>'+n+' of '+findings.length+' workflows have a clue worth reviewing. This draft does not save any rules or take action.</p>'+
    '<div class="stack sm mt">'+findings.map(r=>'<div class="mini"><h3>'+esc(r.name)+'</h3><p class="tiny">'+(r.status==='candidate'?'Candidate to review':'Human review needed')+'</p>'+
    '<p>Later cases: '+r.base+' / '+r.samples+' matched without the clue'+(r.key?' · '+r.measured+' / '+r.samples+' with '+field(r.key):'')+'.</p>'+
    (r.status==='candidate'?'<p>'+r.exceptions+' later decisions still differed. '+esc(r.reason)+'</p>':'<p>'+esc(r.reason)+'</p>')+'</div>').join('')+'</div>'+
    '<p class="tiny mt">The model chooses one clue using earlier cases, then checks it on the later quarter. Agreement is not proof of correctness or cause.'+
    (project===Custom?' Repeated or correlated records can overstate agreement.':' These are fictional practice records.')+'</p>'+
    '<div class="row mt"><button class="primary" type="button" id="downloadBrief">'+ico('Download',16)+'Download draft</button></div>');
  $('downloadBrief').onclick=()=>{
    const output=['SUCCESSOR AI / DRAFT HANDOVER','Developer: Nayan Nemade',project===Custom?'Imported decision history':'Fictional demonstration data','Review with the expert before acting.',''];
    findings.forEach(r=>{
      output.push(r.name,r.status==='candidate'?'Candidate to review':'Human review needed','Later cases: '+r.base+' of '+r.samples+' matched without the clue.');
      if(r.key)output.push(E.title(r.key)+': '+r.measured+' of '+r.samples+' later cases matched.');
      if(r.status==='candidate'){
        output.push(r.exceptions+' later decisions still differed.');
        r.rules.forEach(rule=>output.push('Check: '+ruleText(rule)+' → '+rule.action+' ('+rule.hits+'/'+rule.n+' earlier matches)'));
      }
      output.push(r.reason,'');
    });
    output.push('One clue is selected from earlier cases before measuring the later quarter. Agreement does not establish correctness or causality. Repeated cases can overstate agreement.');
    download('Successor-Draft-Handover.txt',output.join('\r\n'),'text/plain;charset=utf-8');
  };
}
function report(){
  const {baseline,total,hits}=metrics();
  const data=['SUCCESSOR AI   /   HANDOVER REPORT',project.name+' • '+project.role,project===Custom?'Imported decision history':'Fictional demonstration cases',new Date().toISOString().slice(0,10),'',rows.length+' past decisions across '+tasks.length+' workflows','Visible fields only   '+baseline+'/'+total+' matches','With saved rules      '+hits+'/'+total+' matches',''];
  tasks.forEach((t,i)=>{
    const m=selected(t,i);
    data.push((i+1)+'. '+t.name.toUpperCase(),promptOf(i),'Visible fields: '+(t.visible.map(E.title).join(', ')||'None'),'Baseline agreement: '+t.base.hits+'/'+t.test.length);
    if(m){
      data.push('Saved clue: '+E.title(m.key),'Agreement with clue: '+m.hits+'/'+t.test.length);
      m.rules.forEach(r=>data.push('  '+ruleText(r)+' → '+r.action+' ('+r.hits+'/'+r.n+' training cases)'));
      if(notes[i].note)data.push('Expert note: '+notes[i].note);
      data.push('Suggested interface change: '+improvement(i,m));
    }else data.push('No reviewed rule saved.',t.best?'Investigate: '+E.title(t.best.key):'Ask for more examples.');
    data.push('');
  });
  data.push('The first 75% of each task train a categorical decision tree. Cross-validation ranks additional fields. Match counts use the remaining cases. Confirm suggestions with the expert before use.');
  download('Successor-Handover.txt',data.join('\r\n'),'text/plain;charset=utf-8');
}
function demoStep(index){
  const currentFocus=document.activeElement;
  demo=index;simulated=index>0;
  if(index>3||index<0){
    const returnFocus=$('demo').contains(currentFocus)||currentFocus?.dataset.do==='end-demo';
    demo=-1;simulated=false;$('demo').hidden=true;navigate('home');
    if(returnFocus)$('intro').querySelector('[data-do="demo"]')?.focus({preventScroll:true});
    return;
  }
  const tips=['Start with a sample scenario. The map labels show the workflows you can explore.',
    'The expert is away. See how many earlier decisions the model can match with only visible information.',
    'A missing clue can change the decision. Try Discover after the demo to compare two cases.',
    'Reviewed clues belong in the Playbook. Practise the handover to see what still needs explaining.'];
  $('demo').hidden=false;
  $('demo').innerHTML='<div class="sides"><span><span class="category">Guided demo · '+(index+1)+' / 4</span>'+tips[index]+'</span><button class="icon-btn" data-do="end-demo" aria-label="Exit guided demo">'+ico('X')+'</button></div>'+
    '<div class="row demo-controls">'+(index>0?btn('demo-back','Back'): '')+btn('demo-next',index===3?'Explore the evidence':'Next step','primary')+'</div>';
  navigate('home');orbit.spin();
  $('demo').querySelector('[data-do="demo-next"]').focus({preventScroll:true});
}
function expand(value){
  document.body.classList.toggle('expanded',value);controls();
  if(value)$('stage').querySelector('canvas').focus({preventScroll:true});
}
function inspect(i,edit=false){
  const onPage=screen==='lab';
  focus=i;signal=edit?Math.max(0,candidates(tasks[i]).findIndex(m=>m.key===notes[i]?.key)):0;
  navigate('lab',!onPage);
  if(onPage&&innerWidth<=760)$('workspace').querySelector('.panel').scrollIntoView({block:'start'});
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button[data-do]');
  if(!b || b.disabled)return;
  const action=b.dataset.do,i=Number(b.dataset.i);
  if(demo>=0 && !['pause','expand','end-demo','demo-next','demo-back'].includes(action))demoStep(-1);
  if(document.body.classList.contains('expanded') && !['expand','pause'].includes(action))expand(false);
  switch(action){
    case 'nav':navigate(b.dataset.i);break;
    case 'home':simulated=false;navigate('home');break;
    case 'simulate':simulated=true;orbit.spin();home();break;
    case 'reset':simulated=false;orbit.reset();home();break;
    case 'pause':orbit.pause(!orbit.paused);controls();break;
    case 'expand':expand(!document.body.classList.contains('expanded'));break;
    case 'profiles':profiles();break;
    case 'profile':if(project!==E.profiles[i])load(i);$('sheet').close();navigate('home');break;
    case 'close':$('sheet').close();break;
    case 'help':help();break;
    case 'import':importer();break;
    case 'choose':$('csvFile').click();break;
    case 'template':download('Successor-Sample.csv',E.exportCSV(E.sample(E.profiles[0])),'text/csv;charset=utf-8');break;
    case 'demo':demoStep(0);break;
    case 'demo-back':demoStep(demo-1);break;
    case 'demo-next':
      if(demo===3){demoStep(-1);simulated=true;inspect(Math.max(0,tasks.findIndex(t=>t.best)));$('workspace').querySelector('h1')?.focus({preventScroll:true});}
      else demoStep(demo+1);
      break;
    case 'journey':{
      const destination=b.dataset.i;
      if(destination==='home'){if(!simulated){simulated=true;orbit.spin();home();}window.scrollTo({top:0,behavior:'instant'});$('intro').querySelector('h1')?.focus({preventScroll:true});}
      else if(destination==='lab'){inspect(Math.max(0,tasks.findIndex(t=>t.best)));$('workspace').querySelector('h1')?.focus({preventScroll:true});}
      else{navigate(destination);$('workspace').querySelector('h1')?.focus({preventScroll:true});}
      break;
    }
    case 'end-demo':demoStep(-1);break;
    case 'inspect':inspect(i);break;
    case 'edit':inspect(i,true);break;
    case 'lab':inspect(Math.max(0,tasks.findIndex((t,j)=>t.best && !notes[j])));break;
    case 'signal':signal=i;lab();$('workspace').querySelector('.choice.active')?.focus({preventScroll:true});break;
    case 'save':save();break;
    case 'book':navigate('book');break;
    case 'remove':modal('Remove this rule?','<p class="mb">This clears the saved clue and note for '+esc(tasks[i].name)+'. The original cases stay available.</p><div class="row">'+btn('confirm-remove','Remove rule','primary',i)+btn('close','Cancel')+'</div>');break;
    case 'confirm-remove':delete notes[i];persist();quiz=null;$('sheet').close();playbook();break;
    case 'export':report();break;
    case 'brief':draftBrief();break;
    case 'practice':navigate('practice');break;
    case 'start':startQuiz();break;
    case 'stop-quiz':quiz=null;practice();break;
    case 'answer':{
      const current=quiz.cases[quiz.step];
      if(quiz.answers.length>quiz.step)break;
      const a=tasks[current.i].actions[i];quiz.answers.push(a);
      if(a===current.row.action)quiz.score++;
      practice();$('workspace').querySelector('[data-do="next"]').focus({preventScroll:true});
      $('workspace').querySelector('[data-do="next"]').scrollIntoView({block:'nearest'});break;
    }
    case 'next':quiz.step++;navigate('practice');break;
  }
});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!$('sheet').open){
    if(document.body.classList.contains('expanded'))expand(false);
    else if(demo>=0)demoStep(-1);
  }
});
$('sheet').addEventListener('close',()=>{if(!$('sheet').open)$('sheet').replaceChildren();});
$('sheet').addEventListener('click',e=>{
  if(e.target===$('sheet')){
    const box=$('sheet').getBoundingClientRect();
    if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)$('sheet').close();
  }
});
$('help').innerHTML=ico('CircleHelp',20);
$('upload').innerHTML=ico('Upload',16)+'Import CSV';
$('draghint').innerHTML=ico('MoveHorizontal',15)+'Drag to rotate';
$('stars').innerHTML=Array.from({length:185},(_,i)=>{
  const size=i%9===0?2:1;
  return '<i style="left:'+Math.random()*100+'%;top:'+Math.random()*100+'%;width:'+size+'px;height:'+size+'px;animation-delay:-'+(i%47)*.19+'s;color:'+(i%2?'#f7d5c4':'#b9a3f9')+'"></i>';
}).join('');
load(0);navigate('home');
})();
