"""Rebuild a catalogue stabilizer chain with SymPy 1.14.0 from generated geometry.

Usage: python scripts/color-chain.py public/models/pg-dino.json
The release ships the computed tables; no Python package is needed to play.
"""
import json, sys, collections
from pathlib import Path
from sympy.combinatorics import Permutation, PermutationGroup

def build(model):
    n=len(model['solved'])
    names=model['selectable']; generators=[]
    for name in names:
        dest=list(range(n))
        for cycle in model['turns'][name]:
            for i,v in enumerate(cycle):dest[v]=cycle[(i+1)%len(cycle)]
        generators.append(Permutation(dest))
    cells=[c for orbit in model['pieces'].values() for c in orbit if c]
    # Prefer pieces recognizable by their full colour signature.
    cells.sort(key=lambda c:-len(c))
    slots={c[0]:c for c in cells}
    base,strong,parts=PermutationGroup(generators).schreier_sims_incremental(base=list(slots),slp_dict=True)
    lookup={g:[i+1] for i,g in enumerate(generators)}
    def word(g):
        if g in lookup:return lookup[g]
        if ~g in lookup:return [-s for s in reversed(lookup[~g])]
        parts_for_g=parts.get(g)
        if not parts_for_g:
            inv=word(~g)
            return [-t for t in reversed(inv)]
        result=[]
        for factor in reversed(parts_for_g):
            for t in word(factor):
                if result and result[-1]==-t:result.pop()
                else:result.append(t)
                if len(result)>1600:raise ValueError('excessively long basis word')
        lookup[g]=result
        return result
    strong_words=[word(g) for g in strong]
    for g,w in zip(strong,strong_words):
        replay=Permutation(list(range(n)))
        for t in w:replay=replay*(generators[t-1] if t>0 else ~generators[-t-1])
        if replay!=g:raise ValueError('uncertified word')
    rows=[];live=list(range(len(strong)))
    for b in base:
        paths={b:[]};queue=collections.deque([b])
        while queue:
            v=queue.popleft()
            for j in live:
                u=strong[j](v)
                if u not in paths:paths[u]=paths[v]+[j];queue.append(u)
        if len(paths)>1:rows.append([slots.get(b,[b]),list(paths.values())])
        live=[j for j in live if strong[j](b)==b]
    return {'names':names,'words':strong_words,'rows':rows}

if __name__=='__main__':
    m=json.loads(Path(sys.argv[1]).read_text())
    d=build(m)
    out=Path('data/chains',m['id']+'.json');out.write_text(json.dumps(d,separators=(',',':'))+'\n')
    print(m['id'],len(d['rows']),out.stat().st_size)
