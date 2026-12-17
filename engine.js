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
  function csv(text) {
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
      } else if(c===',' || c==='\n') {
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
  const api = {train,predict,rules,analyze,compareCases,csv,profiles,sample,title,exportCSV};
  if (typeof module!=='undefined' && module.exports) module.exports=api;
  else root.Successor=api;
})(typeof window==='undefined'?globalThis:window);
