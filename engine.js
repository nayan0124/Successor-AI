/* Successor AI – tiny, deterministic categorical decision trees. No network or dependencies. */
(function (root) {
  'use strict';
  const unique = values => [...new Set(values)];
  function partition(rows, key) {
    const groups = new Map();
    for (const r of rows) {
      if (!groups.has(r[key])) groups.set(r[key], []);
      groups.get(r[key]).push(r);
    }
    return groups;
  }
  function entropy(rows) {
    let h = 0;
    for (const group of partition(rows,'action').values()) {
      const p = group.length / rows.length;
      h -= p * Math.log2(p);
    }
    return h;
  }
  // Fit on past decisions only. Ties are stable, in first-seen order.
  function train(rows, fields, depth = 0) {
    const counts = [...partition(rows,'action')].sort((a,b)=>b[1].length-a[1].length);
    const node = { action: counts[0][0], n: rows.length, hits: counts[0][1].length };
    if (!fields.length || depth >= 4 || counts.length < 2 || rows.length < 4) return node;
    const h = entropy(rows);
    let gain = 0.00001, best;
    for (const key of fields) {
      const groups = partition(rows, key);
      if (groups.size < 2 || groups.size > 12 || [...groups.values()].some(g=>g.length<2)) continue;
      let g = h;
      for (const members of groups.values()) g -= members.length / rows.length * entropy(members);
      if (g > gain) { gain = g; best = { key, groups }; }
    }
    if (!best) return node;
    node.key = best.key;
    node.gain = gain;
    node.children = new Map();
    for (const [val, subset] of best.groups) {
      node.children.set(val,train(subset,fields.filter(k=>k!==node.key),depth+1));
    }
    return node;
  }
  function predict(tree, row) {
    while (tree.key && tree.children.has(row[tree.key])) tree = tree.children.get(row[tree.key]);
    return tree.action;
  }
  function rules(tree, path = []) {
    if (!tree.key) return [{path,action:tree.action,hits:tree.hits,n:tree.n}];
    return [...tree.children].flatMap(([value,child]) => rules(child, [...path,[tree.key,value]]));
  }
  function crossValidate(rows, fields) {
    // Three contiguous folds within the development data. The final quarter is untouched.
    let correct = 0;
    for (let i = 0; i < 3; i++) {
      const start = Math.floor(i*rows.length/3), end = Math.floor((i+1)*rows.length/3);
      const tree = train(rows.slice(0,start).concat(rows.slice(end)),fields);
      for (const r of rows.slice(start,end)) correct += Number(predict(tree,r)===r.action);
    }
    return correct;
  }
  function model(training, test, fields, key = '') {
    const list = key ? fields.concat(key) : fields;
    const cv = crossValidate(training,list);
    const tree = train(training,list);
    const hits = test.filter(r=>predict(tree,r)===r.action).length;
    return { key, tree, hits, cv, rules:rules(tree) };
  }
  function compareCases(rows, visible, key) {
    const seen = new Map();
    for (const row of rows) {
      const sig = JSON.stringify(visible.map(f=>row[f]));
      if (!seen.has(sig)) seen.set(sig, new Map());
      const group = seen.get(sig);
      for (const other of group.values()) {
        if (other.action!==row.action && other[key]!==row[key]) return [other,row];
      }
      group.set(JSON.stringify([row.action,row[key]]),row);
    }
    return [];
  }
  function analyze(rows) {
    if (!rows.length || rows.length>5000) throw Error('Use between 12 and 5,000 rows.');
    const keys = Object.keys(rows[0]);
    const visible = keys.filter(k=>k.startsWith('shown_'));
    const hidden = keys.filter(k=>k.startsWith('check_'));
    if (!keys.includes('task') || !keys.includes('action') || !hidden.length)
      throw Error('Include task, action and at least one check_ column.');
    const tasks = partition(rows,'task');
    if (tasks.size>15) throw Error('Use at most 15 distinct tasks.');
    const results = [];
    for (const [name,data] of tasks) {
      if (data.length<12) throw Error('Each task needs at least 12 examples. Check “'+name+'”.');
      const actions = unique(data.map(r=>r.action));
      if (actions.length<2 || actions.length>8) throw Error('Use 2–8 actions for “'+name+'”.');
      const split = Math.floor(data.length * .75);
      const training = data.slice(0,split), test = data.slice(split);
      const base = model(training,test,visible);
      const candidates = hidden.filter(k=>unique(training.map(r=>r[k])).length<=12)
        .map(k=>model(training,test,visible,k)).sort((a,b)=>b.cv-a.cv);
      if (!candidates.length) throw Error('Each task needs a check_ field with at most 12 different values.');
      const top = candidates[0];
      const best = top.cv>base.cv && top.rules.some(rule=>rule.path.some(([k])=>k===top.key)) ? top : null;
      results.push({name,visible,actions,training,test,base,candidates,best});
    }
    return results;
  }
  function readGrid(text, delimiter) {
    if(text.length > 2000000) throw Error('Keep the CSV under 2 MB.');
    text = text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
    const grid = [];
    let row = [], field = '', quoted = false, closed = false;
    for (let i=0;i<=text.length;i++) {
      const c = i===text.length ? '\n' : text[i];
      if (quoted) {
        if (c==='"' && text[i+1]==='"') {field+='"';i++;}
        else if (c==='"') {quoted=false;closed=true;}
        else field+=c;
      } else if(c===delimiter || c==='\n') {
        row.push(field.trim());
        if(row.length>16) throw Error('Limit the CSV to 16 columns.');
        field='';closed=false;
        if (c==='\n') {
          if(row.some(Boolean)) grid.push(row);
          if(grid.length>5001) throw Error('Use at most 5,000 rows.');
          row=[];
        }
      } else if(c==='"' && !field && !closed) quoted=true;
      else if(c==='"' || closed) throw Error('Check the quotation marks in your file.');
      else field+=c;
    }
    if (quoted) throw Error('Unclosed quotation mark in the CSV.');
    return grid;
  }
  function csv(text) {
    const grid=readGrid(text,',');
    const keys = (grid.shift() || []).map(k=>k.toLowerCase());
    if(keys.length!==unique(keys).length) throw Error('Column names must be unique.');
    if(keys.some(k=>!/^(task|action|(?:shown_|check_)[a-z0-9][a-z0-9_]{0,39})$/.test(k)))
      throw Error('Use task, action, shown_name and check_name headers. Use underscores for spaces.');
    return grid.map((r,i)=>{
      if(r.length!==keys.length || r.some(v=>!v || v.length>80 || /[\n\x00-\x1f]/.test(v)))
        throw Error('Check row '+(i+2)+'. Fill every field with 1–80 characters on one line.');
      return Object.fromEntries(keys.map((k,j)=>[k,r[j]]));
    });
  }
  function evidence(task) {
    const samples=task.test.length,base=task.base.hits,clue=task.best;
    const measured=clue ? clue.hits : null;
    const result={name:task.name,samples,base,measured,key:clue?.key||null,rules:[],exceptions:null};
    if(task.training.length<24 || samples<10)
      return {...result,status:'review',reason:'Too few cases for an automated suggestion. Collect more decisions before changing the workflow.'};
    if(!clue)
      return {...result,status:'review',reason:'No extra detail improved the earlier-case checks. Ask the expert for examples that differ.'};
    if(measured-base<2)
      return {...result,status:'review',reason:'The leading clue did not add at least two matches on later cases. Review it with the expert before using it.'};
    return {...result,status:'candidate',reason:'Compare this clue with the expert before adding it to the handover.',
      exceptions:samples-measured,rules:clue.rules.filter(r=>r.path.some(([key])=>key===clue.key))
        .sort((a,b)=>b.n-a.n).slice(0,3)};
  }
  function delimiterOf(text) {
    const counts = new Map([',',';', '\t'].map(mark=>[mark,0]));
    let quoted = false;
    for(let i=0;i<text.length;i++){
      const c=text[i];
      if(c==='"'){
        if(quoted && text[i+1]==='"') i++;
        else quoted=!quoted;
      }else if(!quoted){
        if(c==='\r'||c==='\n') {
          if([...counts.values()].some(Boolean) || text.slice(0,i).trim()) break;
        } else if(counts.has(c)) counts.set(c,counts.get(c)+1);
      }
    }
    return [...counts].sort((a,b)=>b[1]-a[1])[0][0];
  }
  function importTable(text) {
    if(typeof text!=='string'||text.includes('\x00')||text.includes('\uFFFD'))
      throw Error('Save the file as UTF-8 CSV and try again.');
    const delimiter=delimiterOf(text.replace(/^\uFEFF/,''));
    const grid=readGrid(text,delimiter);
    const headers=grid.shift()||[];
    if(!headers.length||!grid.length) throw Error('Include a header row and at least one data row.');
    if(headers.some(h=>!h||h.length>100||/[\x00-\x1f]/.test(h)))
      throw Error('Give each column a nonempty name of 100 characters or fewer.');
    if(unique(headers.map(h=>h.toLowerCase())).length!==headers.length)
      throw Error('Give each column a different name, then save the CSV again.');
    const rows=grid.map((r,i)=>{
      if(r.length>headers.length) throw Error('Data row '+(i+1)+' has more cells than the header. Check the separators.');
      if(r.some(v=>v.length>2048)) throw Error('Keep each cell under 2,048 characters. Check data row '+(i+1)+'.');
      return Array.from({length:headers.length},(_,j)=>r[j]||'');
    });
    return {headers,rows};
  }
  function quality(table) {
    const columns=table.headers.map(name=>({name,missing:0}));
    let incomplete=0,repeated=0;
    const seen=new Set();
    for(const r of table.rows){
      if(r.some(v=>!v)) incomplete++;
      r.forEach((v,i)=>{if(!v)columns[i].missing++;});
      const key=JSON.stringify(r);
      if(seen.has(key)) repeated++;
      seen.add(key);
    }
    return {total:table.rows.length,incomplete,repeated,columns};
  }
  function mappingDefaults(headers) {
    return headers.map(name=>{
      const key=name.toLowerCase().trim().replace(/[ -]+/g,'_');
      if(key==='task'||key==='workflow') return 'task';
      if(['action','recorded_action','recorded_decision'].includes(key)) return 'action';
      if(key.startsWith('shown_')) return 'shown';
      if(key.startsWith('check_')) return 'check';
      return '';
    }).map((role,i,roles)=>['task','action'].includes(role)&&roles.indexOf(role)!==i?'':role);
  }
  function mapDecisions(table,roles) {
    if(roles.length!==table.headers.length||roles.some(r=>!['','task','action','shown','check'].includes(r)))
      throw Error('Review the selected columns.');
    const action=roles.indexOf('action'), task=roles.indexOf('task');
    if(action<0||roles.lastIndexOf('action')!==action) throw Error('Choose exactly one Recorded decision column.');
    if(task>=0&&roles.lastIndexOf('task')!==task) throw Error('Choose at most one Workflow column.');
    if(!roles.includes('check')) throw Error('Choose at least one Extra detail to compare.');
    const used=new Set();
    const features=roles.flatMap((role,i)=>{
      if(role!=='shown'&&role!=='check') return [];
      const name=table.headers[i].toLowerCase().replace(/^(shown|check)_/,'');
      const clean=name.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'_').replace(/^_+|_+$/g,'').slice(0,32)||'column';
      const base=role+'_'+clean;
      const key=used.has(base)?base+'_'+(i+1):base;
      let safe=key;
      while(used.has(safe))safe+='_';
      used.add(safe);
      return [{i,key}];
    });
    return table.rows.map((row,i)=>{
      if(!row[action]) throw Error('A recorded decision is missing in data row '+(i+1)+'. Fix it or use the file check instead.');
      if(task>=0&&!row[task]) throw Error('A workflow is missing in data row '+(i+1)+'. Fill it in or use one workflow.');
      const record={task:task<0?'Imported workflow':row[task],action:row[action]};
      features.forEach(({i:j,key})=>{record[key]=row[j]||'Unknown';});
      if(Object.values(record).some(v=>v.length>80||/[\x00-\x1f]/.test(v)))
        throw Error('Use short, single-line categories (80 characters max). Check data row '+(i+1)+'.');
      return record;
    });
  }
  const profiles = [
    {name:'Maya Rao',role:'Order operations',initials:'MR', tasks:[
      ['Address changes','The customer wants to change the delivery address.','Pickup scan','Not scanned','Scanned','Contact warehouse','Contact courier','Show the courier pickup scan beside the packing status.'],
      ['Replacement orders','A customer reports a damaged item.','Stock status','Available','Out of stock','Ship replacement','Offer refund','Display replacement stock in the damage claim form.'],
      ['Delivery delays','A customer is waiting for a delayed parcel.','Last update','Under 24 h','Over 24 h','Share tracking','Open tracing case','Show the time since the latest tracking event.']
    ],common:['Order status','Packed','Delivery speed','Standard','Express','Payment type','Prepaid','Pay on delivery']},
    {name:'Arjun Mehta',role:'Cloud operations',initials:'AM',tasks:[
      ['Deployment alerts','A new release triggered a latency alert.','Version comparison','Both slow','New version slow','Check upstream','Pause rollout','Compare old and new version latency in every release alert.'],
      ['Job timeouts','A batch job timed out.','Write status','Committed','No writes','Verify output','Queue retry','Display write confirmation next to timeout events.'],
      ['Traffic spikes','Requests per minute suddenly doubled.','Queue trend','Stable','Growing','Keep monitoring','Review capacity','Add the queue trend to the traffic view.']
    ],common:['Environment','Production','Region','West','East','Shift','Day','Night']},
    {name:'Sara Kim',role:'Customer support',initials:'SK',tasks:[
      ['Login issues','A customer cannot access the app.','Service status','Healthy','Incident','Guide recovery','Share incident update','Show active service issues on incoming login tickets.'],
      ['Feature requests','A customer asks for a new feature.','Existing request','Found','Not found','Add a vote','Create request','Check earlier requests before opening a new one.'],
      ['Bug reports','A customer reports a broken page.','Reproduction','Confirmed','Unclear','Send to engineering','Ask for steps','Include a reproduction checklist in the ticket.']
    ],common:['Queue','General','Channel','Email','Chat','Account','Standard','Plus']}
  ];
  const slug = s=>s.toLowerCase().replaceAll(' ','_');
  const title = k=>k.replace(/^(shown|check)_/,'').replaceAll('_',' ').replace(/^\w/,s=>s.toUpperCase());
  function sample(profile) {
    const [label,status,weak,x,y,other,a,b] = profile.common;
    const rows = [];
    profile.tasks.forEach(([task,prompt,signal,lo,hi,left,right],i)=>{
      // 36 development cases and 12 later cases. A few cases deliberately defy the simple split.
      for(let j=0;j<48;j++) {
        const n=(j*5+i*3)%12;
        const high=n%2===1, exception=i===1 && n===4 || i===2 && (n===3 || n===8);
        const row={task,action:high!==exception ? right : left,['shown_'+slug(label)]:status};
        row['check_'+slug(weak)] = (n<8 ? high : !high) ? y : x;
        for (const t of profile.tasks) row['check_'+slug(t[2])] = t[0]===task ? (high?hi:lo) : 'Not applicable';
        row['check_'+slug(other)] = Math.floor(n/2)%2 ? a : b;
        rows.push(row);
      }
    });
    return rows;
  }
  function exportCSV(rows) {
    const headers = Object.keys(rows[0]);
    const quote = s=>'"'+s.replaceAll('"','""')+'"';
    return [headers.join(','),...rows.map(r=>headers.map(k=>quote(r[k])).join(','))].join('\r\n');
  }
  const api = {train,predict,rules,analyze,compareCases,evidence,csv,importTable,quality,mappingDefaults,mapDecisions,profiles,sample,title,exportCSV};
  if (typeof module!=='undefined' && module.exports) module.exports=api;
  else root.Successor=api;
})(typeof window==='undefined'?globalThis:window);
