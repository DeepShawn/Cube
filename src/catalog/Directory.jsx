import React,{useState} from 'react';
import {Button,GlassCard,SearchField,Select} from '../ui.jsx';
import {models,references} from './library.js';
export default function Directory({choose}) {
  const [query,setQuery]=useState(''),[family,setFamily]=useState('all'),[limit,setLimit]=useState(24);
  const match=s=>s.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());
  const rows=models.filter(m=>(family==='all'||family===m.family)&&(match(m.name)||match(m.en)));
  const sources=references.filter(m=>match(m.name));
  return <><div className="directory-tools"><SearchField aria-label="查找魔方" placeholder="搜索名称、阶数或英文别名" value={query} onValueChange={v=>{setQuery(v);setLimit(24);}}/><Select aria-label="按机制筛选" value={family} onValueChange={v=>{setFamily(v);setLimit(24);}} items={[{value:'all',label:'全部类别'},...[...new Set(models.map(m=>m.family))].map(value=>({value,label:value}))]}/></div>
    <p className="hint">可交互型号 {rows.length} 款</p><div className="directory-grid">{rows.slice(0,limit).map(m=><GlassCard className="panel model-card" key={m.id}><span className="mini">{m.family}</span><h2>{m.name}</h2><p>{m.en}</p><Button onClick={()=>choose(m.id)}>打开练习</Button></GlassCard>)}</div>
    {rows.length>limit&&<Button onClick={()=>setLimit(limit+36)}>显示更多型号</Button>}
    <details className="reference-list"><summary>查看收藏资料索引（{sources.length} 项）</summary><p className="hint">来自 Jaap’s Puzzle Page，含独立型号、外观和地区别名。每条可回到原始资料，已匹配可交互模型的条目可直接练习。</p><ul>{sources.map((r,i)=><li key={i}><a href={r.source} target="_blank" rel="noreferrer">{r.name} ↗</a>{r.id&&<Button onClick={()=>choose(r.id)}>练习</Button>}</li>)}</ul></details></>;
}
