// IDs for generated geometry are stable across changes to translated names.
export const geometryId = name => 'pg-' + name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/-$/,'');
const titles = {
  skewb:'斜转魔方', 'master skewb':'大师斜转', 'professor skewb':'教授斜转', helicopter:'直升机魔方', 'curvy copter':'曲线直升机', dino:'恐龙魔方', pyramorphix:'二阶粽子', mastermorphix:'三阶粽子', tetraminx:'无尖金字塔', megaminx:'五魔方', gigaminx:'五阶五魔方', teraminx:'七阶五魔方', petaminx:'九阶五魔方', FTO:'面转八面体', 'master FTO':'大师面转八面体','skewb diamond':'钻石斜转','master pyraminx':'大师金字塔','professor pyraminx':'教授金字塔','pyraminx crystal':'金字塔水晶', 'master tetraminx':'大师无尖金字塔', starminx:'星魔方', 'starminx 2':'星魔方 II',
};
export function modelTitle(name) {const n=name.match(/^(\d+)x\1x\1$/);return titles[name] || (n ? n[1]+' 阶魔方' : name);}
export function familyOf(name,desc) {
  if (/^(\d+)x\1x\1$/.test(name)) return '正阶';
  return ({c:'立方异形',t:'四面体',o:'八面体',d:'十二面体',i:'二十面体'})[desc[0]] || '特殊机构';
}
export const featured=[
 {id:'222',name:'二阶魔方',en:'2x2x2 Pocket Cube',family:'正阶'},
 {id:'333',name:'三阶魔方',en:'3x3x3 Rubik’s Cube',family:'正阶'},
 {id:'pyram',name:'金字塔魔方',en:'Pyraminx',family:'四面体'},
];
