// Buih Radar dashboard: renders window.RADAR (data.js written by main.ts).
(function(){
'use strict';
var D=window.RADAR; if(!D) return;
var $=function(id){return document.getElementById(id)};
var fmt=function(n){return n>=1e9?'$'+(n/1e9).toFixed(2)+'B':n>=1e6?'$'+(n/1e6).toFixed(1)+'M':'$'+Math.round(n/1e3)+'K'};
var pct=function(n){return n==null?'—':(n>0?'+':'')+n.toFixed(1)+'%'};
var age=function(d){return d>=365?(d/365).toFixed(1)+'y':d+'d'};
$('meta').textContent='Snapshot '+D.as_of+' · '+D.source+' · watchlist floor '+fmt(D.floor_usd);
$('stats').innerHTML=[[D.rows.length,'RANKED'],[D.watchlist_size,'WATCHLIST'],[D.early_size,'EARLY FINDS'],[D.live_size,'LIVE SET ASIDE']]
  .map(function(s){return '<div class="stat"><b>'+s[0]+'</b><span>'+s[1]+'</span></div>'}).join('');
var cats=[...new Set(D.rows.map(function(r){return r.category}))].sort();
cats.forEach(function(c){var o=document.createElement('option');o.textContent=c;$('cat').appendChild(o)});
var sel=D.rows[0];
function detail(r){
  sel=r;
  var bars=[['TVL base',fmt(r.tvl_usd),Math.min(100,Math.log10(r.tvl_usd)*11)],
    ['Category multiple ×'+r.multiple,'median mcap/TVL',r.multiple*40],
    ['Momentum ×'+r.momentum,'7d '+pct(r.change_7d),r.momentum*60],
    ['Seasoning ×'+r.seasoning,age(r.age_days)+' no token',r.seasoning*70],
    ['Breadth ×'+r.breadth,r.chains.length+' chains',r.breadth*60]];
  $('detail').innerHTML='<h2>#'+r.rank+' '+r.name+'</h2><div class="cat">'+r.category+' · '+r.risk+
    (r.watchlist?' · watchlist':' · early find')+'</div><div class="big">'+fmt(r.implied_value_usd)+'</div>'+
    '<div>implied token value if the record stayed as it is</div>'+
    bars.map(function(b){return '<div class="bar"><label><span>'+b[0]+'</span><span>'+b[1]+
      '</span></label><i style="width:'+Math.min(100,b[2])+'%"></i></div>'}).join('')+
    '<h3>Chains</h3><div class="chips">'+r.chains.map(function(c){return '<span>'+c+'</span>'}).join('')+'</div>'+
    '<h3>Farm plan</h3><ol>'+r.farm_steps.map(function(s){return '<li>'+s+'</li>'}).join('')+'</ol>';
  document.querySelectorAll('tbody tr').forEach(function(tr){tr.classList.toggle('sel',tr.dataset.slug===r.slug)});
}
function render(){
  var q=$('q').value.toLowerCase(), cat=$('cat').value, risk=$('risk').value,
      wo=$('watchOnly').checked, key=$('sort').value;
  var rows=D.rows.filter(function(r){
    return (cat==='all'||r.category===cat)&&(risk==='all'||r.risk===risk)&&(!wo||r.watchlist)&&
      (!q||(r.name+' '+r.category+' '+r.chains.join(' ')).toLowerCase().includes(q));
  }).sort(function(a,b){return (b[key]??-1e18)-(a[key]??-1e18)});
  $('count').textContent=rows.length+' protocols';
  $('rows').innerHTML=rows.slice(0,80).map(function(r){
    return '<tr data-slug="'+r.slug+'"><td class="rank">'+r.rank+'</td><td class="name">'+r.name+
      (r.watchlist?'<span class="watch">WATCHLIST</span>':'')+'</td><td>'+r.category+
      '</td><td class="val">'+fmt(r.implied_value_usd)+'</td><td>'+fmt(r.tvl_usd)+
      '</td><td class="'+(r.change_7d>=0?'up':'down')+'">'+pct(r.change_7d)+'</td><td>'+age(r.age_days)+
      '</td><td>'+r.chains.length+'</td><td><span class="tier '+r.risk+'">'+r.risk+'</span></td></tr>';
  }).join('');
  document.querySelectorAll('tbody tr').forEach(function(tr){
    tr.onclick=function(){detail(D.rows.find(function(r){return r.slug===tr.dataset.slug}))};
  });
  if(rows.length && !rows.includes(sel)) detail(rows[0]); else if(sel) detail(sel);
}
['q','cat','risk','watchOnly','sort'].forEach(function(id){$(id).addEventListener('input',render)});
// Screenshot staging: ?shot=detail picks a mid-board protocol, ?shot=filter pre-filters.
var shot=new URLSearchParams(location.search).get('shot');
if(shot==='filter'){$('risk').value='Early';$('sort').value='change_7d'}
render();
if(shot==='detail') detail(D.rows[4]);
})();
