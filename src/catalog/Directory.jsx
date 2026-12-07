import React, {useState} from 'react';
import {Button, Disclosure, GlassCard, SearchField, Select} from '../ui.jsx';
import {models, references, matchesModel, normalizeName} from './library.js';

const solverLabels = {constructive:'专用求解', chain:'轨道表求解', search:'逐层搜索'};
const option = (value, label=value) => ({value,label});
const families = [option('all','全部类别'), ...[...new Set(models.map(m=>m.family))].map(f=>option(f))];
const solvers = [option('all','全部求解方式'), ...Object.entries(solverLabels).map(([v,l])=>option(v,l))];

export default function Directory({choose}) {
  const [query,setQuery]=useState('');
  const [family,setFamily]=useState('all');
  const [solver,setSolver]=useState('all');
  const [limit,setLimit]=useState(24);
  const [referenceLimit,setReferenceLimit]=useState(24);
  const rows=models.filter(m=>(family==='all'||family===m.family)
    && (solver==='all'||solver===(m.solver||'constructive')) && matchesModel(m,query));
  const word=normalizeName(query);
  const sources=references.filter(m=>normalizeName(m.name).includes(word));
  function search(value){setQuery(value);setLimit(24);setReferenceLimit(24);}
  return <>
    <div className="directory-tools">
      <SearchField aria-label="查找魔方" placeholder="搜索名称、阶数或英文别名" value={query} onValueChange={search}/>
      <Select aria-label="按机制筛选" value={family} items={families} onValueChange={v=>{setFamily(v);setLimit(24);}}/>
      <Select aria-label="按求解方式筛选" value={solver} items={solvers} onValueChange={v=>{setSolver(v);setLimit(24);}}/>
    </div>
    <p className="hint">可交互型号 {rows.length} 款</p>
    <div className="directory-grid">
      {rows.slice(0,limit).map(m=><GlassCard className="panel model-card" key={m.id}>
        <span className="mini">{m.family} · {solverLabels[m.solver||'constructive']}</span>
        <h2>{m.name}</h2><p>{m.en}</p><Button onClick={()=>choose(m.id)}>打开练习</Button>
      </GlassCard>)}
    </div>
    {rows.length>limit&&<Button onClick={()=>setLimit(limit+36)}>显示更多型号</Button>}
    <Disclosure className="reference-list" title={`查看收藏资料索引（${sources.length} 项）`}>
      <p className="hint">Jaap Scherphuis 的机制资料和实物收藏。实物照片在原站打开；已建模的条目可直接练习。</p>
      <ul>{sources.slice(0,referenceLimit).map(r=><li key={r.source+'#'+r.name}>
        <a href={r.source} target="_blank" rel="noreferrer">{r.name} ↗</a>{' '}
        {r.photos.length>0&&<span className="specimen-links">{r.photos.map((url,i)=><a key={url} target="_blank" rel="noreferrer" aria-label={r.name+' 实物图 '+(i+1)} href={url}>{r.photos.length===1?'实物图':String(i+1)}</a>)}</span>}
        {r.id&&<Button onClick={()=>choose(r.id)}>练习</Button>}
      </li>)}</ul>
      {sources.length>referenceLimit&&<Button onClick={()=>setReferenceLimit(n=>n+48)}>更多收藏条目</Button>}
    </Disclosure>
  </>;
}
