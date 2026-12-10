(()=>{'use strict';
// Manual aim only. The Machine Gun repeats shots only while the player holds the trigger.

const $=id=>document.getElementById(id),canvas=$('screen'),ctx=canvas.getContext('2d');
const LOGICAL_WIDTH=900,LOGICAL_HEIGHT=520;
function setupCanvasResolution(){
  const pixelRatio=Math.min(2.5,Math.max(1,window.devicePixelRatio||1));
  canvas.width=Math.round(LOGICAL_WIDTH*pixelRatio);
  canvas.height=Math.round(LOGICAL_HEIGHT*pixelRatio);
  ctx.setTransform(pixelRatio,0,0,pixelRatio,0,0);
  ctx.imageSmoothingEnabled=true;
  ctx.imageSmoothingQuality='high';
}
setupCanvasResolution();
window.addEventListener('resize',setupCanvasResolution,{passive:true});
let storyResumeLevel=1,storyDifficulty='NORMAL';
try{storyDifficulty=localStorage.getItem('ironfront-story-difficulty')||'NORMAL'}catch(e){}
let mode='STORY',coins=0,level=1,hp=100,armor=0,weapon='PISTOL',ammo=12,reserve=36,playing=false,paused=false,bus=false,last=0,lastShot=0,keys={},enemies=[],enemyBolts=[],player={x:2.5,y:11.5,a:0},baseHp=100,muzzleFlashUntil=0,emptyMessageAt=0,footstepPhase=0,cameraKick=0,shotFx=null,waveBreakUntil=0,reloadUntil=0,mouseHeld=false,adPlaying=false,waveAdTimer=null,waveAdCountdownTimer=null,interstitialTimer=null,interstitialCountdownTimer=null;
const ambientMotes=Array.from({length:58},(_,i)=>({
  x:(i*157.31+37)%900,
  y:(i*89.73+21)%520,
  speed:.0025+(i%7)*.00085,
  size:.45+(i%4)*.38,
  phase:i*1.71,
  alpha:.025+(i%5)*.012
}));
function drawAtmosphere(now,horizon){
  const isDesert=mode==='ADVANCE',isForest=mode==='SURVIVAL';
  ctx.save();
  const sunX=isForest?170:isDesert?700:620;
  const glow=ctx.createRadialGradient(sunX,horizon-95,3,sunX,horizon-95,isDesert?250:210);
  glow.addColorStop(0,isDesert?'rgba(255,222,161,.17)':isForest?'rgba(194,218,167,.10)':'rgba(210,220,205,.10)');
  glow.addColorStop(.38,isDesert?'rgba(239,205,148,.055)':'rgba(190,207,187,.035)');
  glow.addColorStop(1,'rgba(150,170,160,0)');
  ctx.fillStyle=glow;ctx.fillRect(0,0,900,Math.min(520,horizon+150));
  const distanceFog=ctx.createLinearGradient(0,horizon-22,0,horizon+100);
  distanceFog.addColorStop(0,'rgba(208,214,195,.015)');
  distanceFog.addColorStop(.42,isDesert?'rgba(226,206,165,.095)':'rgba(190,207,190,.065)');
  distanceFog.addColorStop(1,'rgba(175,190,172,0)');
  ctx.fillStyle=distanceFog;ctx.fillRect(0,horizon-22,900,122);
  const moteColor=isDesert?[229,207,165]:isForest?[187,215,159]:[207,219,211];
  for(const mote of ambientMotes){
    const x=(mote.x+now*mote.speed)%920-10;
    const y=mote.y+Math.sin(now*.00042+mote.phase)*5;
    const depthFade=y<horizon?0.25:Math.min(1,.38+(y-horizon)/250);
    const pulse=.72+.28*Math.sin(now*.001+mote.phase);
    const alpha=mote.alpha*depthFade*pulse;
    ctx.fillStyle='rgba('+moteColor[0]+','+moteColor[1]+','+moteColor[2]+','+alpha+')';
    ctx.beginPath();ctx.arc(x,y,mote.size,0,Math.PI*2);ctx.fill();
    if(isDesert&&mote.size>1.2){
      ctx.globalAlpha=alpha*.4;ctx.fillRect(x-3,y,6,.6);ctx.globalAlpha=1;
    }
  }
  ctx.restore();
}


function drawSkyDetails(now,horizon){
  const isDesert=mode==='ADVANCE',isForest=mode==='SURVIVAL';
  const sunX=isForest?170:isDesert?700:620;
  const sunY=horizon-112;
  ctx.save();
  const glow=ctx.createRadialGradient(sunX,sunY,5,sunX,sunY,isDesert?190:165);
  glow.addColorStop(0,isDesert?'rgba(255,225,173,.22)':isForest?'rgba(220,234,185,.14)':'rgba(235,226,190,.16)');
  glow.addColorStop(.34,isDesert?'rgba(255,211,153,.09)':'rgba(214,228,205,.055)');
  glow.addColorStop(1,'rgba(190,210,190,0)');
  ctx.fillStyle=glow;
  ctx.fillRect(0,0,900,horizon);
  const disc=ctx.createRadialGradient(sunX-5,sunY-5,2,sunX,sunY,25);
  disc.addColorStop(0,'rgba(255,246,215,.72)');
  disc.addColorStop(.55,'rgba(255,230,177,.38)');
  disc.addColorStop(1,'rgba(255,220,165,0)');
  ctx.fillStyle=disc;
  ctx.beginPath();ctx.arc(sunX,sunY,25,0,Math.PI*2);ctx.fill();

  // Soft high-altitude cloud bands add scale without obscuring the skyline.
  const clouds=[
    {x:30,y:53,w:92,h:12},{x:265,y:91,w:118,h:10},
    {x:535,y:47,w:105,h:13},{x:790,y:112,w:126,h:11}
  ];
  clouds.forEach((cloud,index)=>{
    const drift=(now*.0035*(index%2?-.7:1));
    const x=((cloud.x+drift+1100)%1100)-100;
    if(cloud.y>horizon-30)return;
    ctx.fillStyle=isDesert?'rgba(247,225,194,.095)':isForest?'rgba(218,235,218,.075)':'rgba(230,239,232,.085)';
    ctx.beginPath();
    ctx.ellipse(x,cloud.y,cloud.w*.44,cloud.h*.54,0,0,Math.PI*2);
    ctx.ellipse(x-cloud.w*.19,cloud.y+2,cloud.w*.23,cloud.h*.42,0,0,Math.PI*2);
    ctx.ellipse(x+cloud.w*.17,cloud.y-2,cloud.w*.25,cloud.h*.48,0,0,Math.PI*2);
    ctx.fill();
    ctx.strokeStyle='rgba(255,244,218,.08)';
    ctx.lineWidth=1;
    ctx.beginPath();ctx.moveTo(x-cloud.w*.38,cloud.y+cloud.h*.45);ctx.lineTo(x+cloud.w*.34,cloud.y+cloud.h*.45);ctx.stroke();
  });
  ctx.restore();
}

function drawCinematicHud(now){
  const bearing=(90-player.a*180/Math.PI+360)%360;
  const degrees=Math.round(bearing);
  const directions=['N','NE','E','SE','S','SW','W','NW'];
  const direction=directions[Math.round(bearing/45)%8];
  const center=450;
  ctx.save();
  ctx.fillStyle='rgba(5,12,13,.72)';
  ctx.fillRect(center-104,12,208,31);
  ctx.strokeStyle='rgba(196,205,176,.38)';
  ctx.lineWidth=1;
  ctx.strokeRect(center-104,12,208,31);
  ctx.fillStyle='#d7c990';
  ctx.font='bold 10px monospace';
  ctx.textAlign='center';
  ctx.fillText(direction+'  /  '+String(degrees).padStart(3,'0')+'°',center,32);
  ctx.strokeStyle='rgba(218,219,191,.38)';
  for(let i=0;i<9;i++){
    const x=center-83+i*20.75;
    const h=i===4?8:(i%2===0?5:3);
    ctx.beginPath();ctx.moveTo(x,16);ctx.lineTo(x,16+h);ctx.stroke();
  }
  ctx.fillStyle='rgba(218,226,205,.48)';
  ctx.font='8px monospace';
  ctx.textAlign='left';
  ctx.fillText('FIELD COMPASS',18,19);
  ctx.textAlign='right';
  ctx.fillText('IRON FRONT  //  LIVE',882,19);
  ctx.restore();
}

let brLoot=[],brStartedAt=0,brDropUntil=0,brZoneRadius=10.8,brZoneCenter={x:12,y:12},brLastZoneTick=0;
let peer=null,peerConn=null,onlineRole='',onlineReady=false,remotePlayer=null,lastNetSend=0,roomCodeValue='',connectionTimer=null;
let onlineMode='DUEL',teamConnections=new Map(),teamPlayers={},teamStarted=false,myPlayerId='',myTeam='';
const BANNED_PEERS_KEY='ironfront-banned-peer-ids-v1';
const BANNED_CLIENT_IDS_KEY='ironfront-banned-player-identities-v1';
const BANNED_CLIENT_MAP_KEY='ironfront-banned-peer-identity-map-v1';
const PLAYER_IDENTITY_KEY='ironfront-player-identity-v1';
function readStringList(key){
  try{
    const value=JSON.parse(localStorage.getItem(key)||'[]');
    return Array.isArray(value)?value.filter(x=>typeof x==='string').map(x=>x.toLowerCase()):[];
  }catch(e){return []}
}
function writeStringList(key,items){
  try{localStorage.setItem(key,JSON.stringify([...new Set(items)]));return true}catch(e){return false}
}
function getBannedPeerIds(){return readStringList(BANNED_PEERS_KEY)}
function saveBannedPeerIds(ids){return writeStringList(BANNED_PEERS_KEY,ids)}
function getBannedClientIds(){return readStringList(BANNED_CLIENT_IDS_KEY)}
function saveBannedClientIds(ids){return writeStringList(BANNED_CLIENT_IDS_KEY,ids)}
function readBanIdentityMap(){
  try{const value=JSON.parse(localStorage.getItem(BANNED_CLIENT_MAP_KEY)||'{}');return value&&typeof value==='object'&&!Array.isArray(value)?value:{}}catch(e){return {}}
}
function getPersistentPlayerIdentity(){
  try{
    // Use the central auth user ID when signed in so a room host can recognize
    // the same authenticated account if it reconnects from another browser.
    const authUser=window.ironFrontAuthUser;
    const accountId=authUser&&!authUser.offline?String(authUser.id||'').trim().toLowerCase():'';
    if(/^[a-z0-9-]{12,128}$/.test(accountId))return 'account-'+accountId;
    let id=localStorage.getItem(PLAYER_IDENTITY_KEY);
    if(id&&/^[a-z0-9-]{12,80}$/i.test(id))return id;
    id=window.crypto&&typeof window.crypto.randomUUID==='function'
      ?window.crypto.randomUUID()
      :'if-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)+'-'+Math.random().toString(36).slice(2);
    localStorage.setItem(PLAYER_IDENTITY_KEY,id);
    return id;
  }catch(e){return 'temporary-'+Math.random().toString(36).slice(2)+'-'+Date.now().toString(36)}
}
function isPeerBanned(id){
  const normalized=String(id||'').trim().toLowerCase();
  return !!normalized&&getBannedPeerIds().includes(normalized);
}
function isConnectionBanned(conn){
  const peerId=String(conn&&conn.peer||'').trim().toLowerCase();
  const identity=String(conn&&conn.metadata&&conn.metadata.playerIdentity||'').trim().toLowerCase();
  return isPeerBanned(peerId)||!!identity&&getBannedClientIds().includes(identity);
}
function getLocalPlayerName(){
  const auth=window.ironFrontAuthUser,authName=auth&&auth.user_metadata&&auth.user_metadata.player_name;
  if(authName)return String(authName).trim().slice(0,20);
  try{const p=JSON.parse(localStorage.getItem('ironfront-local-profile-v1')||'null');if(p&&p.name)return String(p.name).trim().slice(0,20)}catch(e){}
  try{const p=JSON.parse(localStorage.getItem('ironfront-offline-player-v1')||'null');if(p&&p.name)return String(p.name).trim().slice(0,20)}catch(e){}
  return 'PLAYER';
}
function getModerationState(){
  const byId=new Map();
  const ownPeerId=String(myPlayerId||(peer&&peer.id)||'').trim().toLowerCase();
  const addPlayer=(id,name,connected,clientId)=>{
    const peerId=String(id||'').trim();
    if(!peerId||peerId.toLowerCase()===ownPeerId)return;
    const key=peerId.toLowerCase(),previous=byId.get(key)||{};
    byId.set(key,{peerId,clientId:String(clientId||previous.clientId||''),name:String(name||previous.name||'PLAYER').trim().slice(0,20)||'PLAYER',connected:!!(connected||previous.connected)});
  };
  const addConnection=(conn,id)=>{
    if(!conn)return;
    const peerId=String(conn.peer||id||'').trim();
    if(!peerId)return;
    const isOpen=!!conn.open||!!(conn.dataChannel&&conn.dataChannel.readyState==='open');
    if(!isOpen)return;
    const metadata=conn.metadata||{};
    const known=Object.values(teamPlayers||{}).find(p=>p&&String(p.id||'').toLowerCase()===peerId.toLowerCase())||{};
    addPlayer(peerId,metadata.playerName||known.name||'PLAYER',true,metadata.playerIdentity||known.clientId||'');
  };
  Object.values(teamPlayers||{}).forEach(p=>{if(p&&p.id)addPlayer(p.id,p.name||'PLAYER',true,p.clientId||'')});
  if(teamConnections instanceof Map)teamConnections.forEach((conn,id)=>addConnection(conn,id));
  addConnection(peerConn);
  if(peer&&peer.connections&&typeof peer.connections==='object'){
    Object.entries(peer.connections).forEach(([id,items])=>(Array.isArray(items)?items:[items]).forEach(conn=>addConnection(conn,id)));
  }
  const self={peerId:myPlayerId||String(peer&&peer.id||''),name:getLocalPlayerName(),connected:!!(peer&&peer.open),role:onlineRole==='host'?'HOST':'PLAYER'};
  return {isHost:onlineRole==='host',roomCode:roomCodeValue||'',self,players:[...byId.values()].sort((a,b)=>a.name.localeCompare(b.name)),banned:getBannedPeerIds()};
}
function banPeerById(id){
  const requested=String(id||'').trim();
  if(!requested)return {ok:false,message:'SELECT A PLAYER FIRST.'};
  if(onlineRole!=='host')return {ok:false,message:'ONLY THE ROOM HOST CAN BAN PLAYERS. CREATE THE ROOM FROM THIS DEVICE FIRST.'};
  const state=getModerationState();
  const selected=state.players.find(p=>p.peerId.toLowerCase()===requested.toLowerCase())||state.players.find(p=>p.name.toLowerCase()===requested.toLowerCase());
  const normalized=(selected?selected.peerId:requested).trim().toLowerCase();
  const targets=[];
  const addTarget=(conn,fallbackId)=>{const connectionId=String(conn&&conn.peer||fallbackId||'').trim().toLowerCase();if(conn&&connectionId===normalized&&!targets.includes(conn))targets.push(conn)};
  addTarget(peerConn);
  if(teamConnections instanceof Map)teamConnections.forEach((conn,key)=>addTarget(conn,key));
  if(peer&&peer.connections&&typeof peer.connections==='object')Object.entries(peer.connections).forEach(([id,items])=>(Array.isArray(items)?items:[items]).forEach(conn=>addTarget(conn,id)));
  if(!targets.length)return {ok:false,message:'PLAYER CONNECTION NOT FOUND. REFRESH THE PLAYER LIST AND BAN WHILE THE PLAYER IS CONNECTED.'};
  const identities=new Set();
  targets.forEach(conn=>{const identity=String(conn.metadata&&conn.metadata.playerIdentity||'').trim().toLowerCase();if(identity)identities.add(identity)});
  const known=Object.values(teamPlayers||{}).find(p=>p&&String(p.id||'').toLowerCase()===normalized);
  if(known&&known.clientId)identities.add(String(known.clientId).toLowerCase());
  if(selected&&selected.clientId)identities.add(String(selected.clientId).toLowerCase());
  const bans=getBannedPeerIds();if(!bans.includes(normalized))bans.push(normalized);
  const clientBans=getBannedClientIds();identities.forEach(identity=>{if(!clientBans.includes(identity))clientBans.push(identity)});
  const identityMap=readBanIdentityMap();if(identities.size)identityMap[normalized]=[...identities];
  if(!saveBannedPeerIds(bans)||!saveBannedClientIds(clientBans))return {ok:false,message:'COULD NOT SAVE THE BAN. CHECK THIS BROWSER STORAGE.'};
  try{localStorage.setItem(BANNED_CLIENT_MAP_KEY,JSON.stringify(identityMap))}catch(e){}
  let kicked=false;
  targets.forEach(conn=>{try{conn.close();kicked=true}catch(e){}});
  if(peerConn&&String(peerConn.peer||'').trim().toLowerCase()===normalized){peerConn=null;onlineReady=false;remotePlayer=null}
  if(teamConnections instanceof Map){
    let keyToRemove=null;
    teamConnections.forEach((conn,key)=>{if(String(key).toLowerCase()===normalized||String(conn&&conn.peer||'').toLowerCase()===normalized)keyToRemove=key});
    if(keyToRemove!==null){teamConnections.delete(keyToRemove);delete teamPlayers[keyToRemove];kicked=true;teamBroadcast({type:'teamRoster',players:teamRoster()});if($('roomStatus'))$('roomStatus').textContent='Players: '+(teamConnections.size+1)+'/10'}
  }
  if(kicked){if($('onlineStatus'))onlineStatus('PLAYER '+(selected?selected.name:normalized)+' BANNED AND REMOVED.');if(playing)say('PLAYER BANNED BY ROOM ADMIN')}
  return {ok:true,message:kicked?'PLAYER '+(selected?selected.name:normalized)+' BANNED AND REMOVED. FUTURE REJOINS ARE BLOCKED ON THIS HOST.':'PLAYER ID SAVED TO THE BAN LIST. FUTURE CONNECTIONS FROM THIS ID ARE BLOCKED ON THIS HOST.'};
}
function unbanPeerById(id){
  const normalized=String(id||'').trim().toLowerCase();
  if(!normalized)return {ok:false,message:'ENTER THE PLAYER PEER ID.'};
  const next=getBannedPeerIds().filter(x=>x!==normalized);
  const clientBans=getBannedClientIds();
  const identityMap=readBanIdentityMap();
  (identityMap[normalized]||[]).forEach(identity=>{
    const key=String(identity).toLowerCase();
    const index=clientBans.indexOf(key);if(index>=0)clientBans.splice(index,1);
  });
  delete identityMap[normalized];
  if(!saveBannedPeerIds(next)||!saveBannedClientIds(clientBans)){
    return {ok:false,message:'COULD NOT UPDATE THE BAN LIST.'};
  }
  try{localStorage.setItem(BANNED_CLIENT_MAP_KEY,JSON.stringify(identityMap))}catch(e){}
  return {ok:true,message:'PLAYER UNBANNED ON THIS HOST BROWSER. THEY CAN TRY TO REJOIN.'};
}
const remoteStart={host:{x:21.5,y:11.5,a:Math.PI},guest:{x:2.5,y:11.5,a:0}};
const peerConfig={debug:2,config:{iceServers:[
  {urls:'stun:stun.l.google.com:19302'},
  {urls:'stun:stun.cloudflare.com:3478'}
],sdpSemantics:'unified-plan'}};
let turnConfigured=false;
async function loadTurnRelay(){
  let host=$('turnHost').value.trim();
  const apiKey=$('turnApiKey').value.trim();
  if(host.startsWith('https://'))host=host.slice(8);
  if(host.startsWith('http://'))host=host.slice(7);
  host=host.split('/')[0];
  if(!host||!apiKey){$('turnStatus').textContent='ENTER YOUR TURN APP ADDRESS AND API KEY FIRST.';onlineStatus('TURN RELAY SETUP IS REQUIRED FOR SOME NETWORKS.');return false}
  if(host.includes(' ')||!host.includes('.')){$('turnStatus').textContent='CHECK THE APP ADDRESS FORMAT.';return false}
  $('turnStatus').textContent='FETCHING TEMPORARY RELAY CREDENTIALS...';
  try{
    const response=await fetch('https://'+host+'/api/v1/turn/credentials?apiKey='+encodeURIComponent(apiKey),{cache:'no-store'});
    if(!response.ok)throw new Error('HTTP '+response.status);
    const servers=await response.json();
    const hasTurn=Array.isArray(servers)&&servers.some(server=>{
      const urls=Array.isArray(server.urls)?server.urls:[server.urls];
      return urls.some(url=>typeof url==='string'&&(url.toLowerCase().startsWith('turn:')||url.toLowerCase().startsWith('turns:')));
    });
    if(!hasTurn)throw new Error('No TURN server returned');
    peerConfig.config.iceServers=[...servers,{urls:'stun:stun.l.google.com:19302'}];
    turnConfigured=true;
    $('turnStatus').textContent='TURN RELAY READY ON THIS DEVICE.';
    onlineStatus('RELAY READY — YOU CAN CREATE OR JOIN A ROOM.');
    return true;
  }catch(err){
    turnConfigured=false;
    $('turnStatus').textContent='TURN SETUP FAILED: CHECK THE APP ADDRESS AND API KEY.';
    onlineStatus('TURN RELAY COULD NOT BE LOADED. CHECK YOUR PROVIDER SETTINGS.');
    return false;
  }
}
function onlineStatus(message){$('onlineStatus').textContent=message}
function sendNet(data){
  if(onlineMode==='5V5'){
    if(onlineRole==='host')teamConnections.forEach(c=>{if(c.open)c.send(data)});
    else if(peerConn&&peerConn.open)peerConn.send(data);
    return;
  }
  if(peerConn&&peerConn.open)peerConn.send(data);
}
function teamRoster(){return Object.values(teamPlayers)}
function teamSpawn(index){return {x:index<5?2.5:21.5,y:4.5+(index%5)*3.7,a:index<5?0:Math.PI}}
function startTeamMatch(roster){
  teamPlayers={};roster.forEach(p=>teamPlayers[p.id]={...p});
  myPlayerId=peer.id;myTeam=teamPlayers[myPlayerId].team;onlineReady=true;teamStarted=true;
  mode='5V5';level=1;waveBreakUntil=0;reloadUntil=0;hp=100;baseHp=100;configureMap();
  const me=teamPlayers[myPlayerId];player={x:me.x,y:me.y,a:me.a};ammo=gun().clip;reserve=gun().clip*3;
  enemies=[];enemyBolts=[];launch();say('5V5 ONLINE — '+myTeam+' TEAM');
}
function hostTeamData(conn,data){
  if(!data||typeof data!=='object')return;
  if(data.type==='state'&&teamStarted){
    const p=teamPlayers[conn.peer];if(!p)return;
    p.x=data.x;p.y=data.y;p.a=data.a;
    teamBroadcast({type:'teamState',player:p});
  }else if(data.type==='hit'&&teamStarted){
    teamDamage(conn.peer,data.target,data.damage);
  }else if(data.type==='leave'){
    teamConnections.delete(conn.peer);delete teamPlayers[conn.peer];
    teamBroadcast({type:'teamRoster',players:teamRoster()});
    onlineStatus('A PLAYER LEFT THE ROOM.');
  }
}
function teamBroadcast(data){teamConnections.forEach(c=>{if(c.open)c.send(data)})}
function teamDamage(attackerId,targetId,damage){
  const target=teamPlayers[targetId],attacker=teamPlayers[attackerId];
  if(!target||!attacker||target.team===attacker.team||target.hp<=0)return;
  target.hp=Math.max(0,target.hp-(Number(damage)||0));
  if(target.id===myPlayerId){hp=target.hp;hud();if(hp<=0)finishGameOver('ELIMINATED — SPECTATING TEAM')}
  const update={type:'teamHealth',id:target.id,hp:target.hp};
  if(onlineRole==='host')teamBroadcast(update);else sendNet(update);
  if(target.hp<=0&&!Object.values(teamPlayers).some(p=>p.team===target.team&&p.hp>0)){
    const result={type:'teamOver',winner:attacker.team};
    if(onlineRole==='host')teamBroadcast(result);
    finishGameOver(attacker.team===myTeam?'YOUR TEAM WON':'YOUR TEAM LOST');
  }
}
function teamClientData(data){
  if(!data||typeof data!=='object')return;
  if(data.type==='teamRoster'){
    teamPlayers={};data.players.forEach(p=>teamPlayers[p.id]={...p});
    onlineStatus('PLAYERS CONNECTED: '+Object.keys(teamPlayers).length+'/10');
    if($('roomStatus'))$('roomStatus').textContent='Players: '+Object.keys(teamPlayers).length+'/10';
  }else if(data.type==='teamStart'){startTeamMatch(data.players)}
  else if(data.type==='teamState'){teamPlayers[data.player.id]={...data.player}}
  else if(data.type==='teamHealth'){
    if(teamPlayers[data.id])teamPlayers[data.id].hp=data.hp;
    if(data.id===myPlayerId){hp=data.hp;hud();if(hp<=0)finishGameOver('ELIMINATED — SPECTATING TEAM')}
  }else if(data.type==='teamOver'){finishGameOver(data.winner===myTeam?'YOUR TEAM WON':'YOUR TEAM LOST')}
}
function clearConnectionTimer(){if(connectionTimer){clearTimeout(connectionTimer);connectionTimer=null}}
function closeOnline(){
  clearConnectionTimer();onlineReady=false;remotePlayer=null;teamStarted=false;teamPlayers={};teamConnections.forEach(c=>{try{c.close()}catch(e){}});teamConnections.clear();
  if(peerConn){try{peerConn.close()}catch(e){}peerConn=null}
  if(peer){try{peer.destroy()}catch(e){}peer=null}
  roomCodeValue='';onlineRole='';
  if($('roomCreated'))$('roomCreated').classList.add('hidden');
}
function peerErrorMessage(err,phase){
  const type=err&&err.type?err.type:'unknown';
  const messages={
    'peer-unavailable':'ROOM NOT FOUND — CHECK THE CODE. THE HOST MUST KEEP THE ROOM OPEN.',
    'network':'CANNOT REACH THE ONLINE SIGNAL SERVER. CHECK BOTH INTERNET CONNECTIONS.',
    'server-error':'ONLINE SIGNAL SERVER ERROR. TRY CREATING A NEW ROOM.',
    'socket-error':'CONNECTION SERVER ERROR. REFRESH AND TRY AGAIN.',
    'socket-closed':'CONNECTION SERVER CLOSED. REFRESH AND TRY AGAIN.',
    'unavailable-id':'ROOM CODE ALREADY IN USE. CREATE A NEW ROOM.',
    'invalid-id':'INVALID ROOM CODE. CREATE A NEW ROOM.',
    'browser-incompatible':'THIS BROWSER DOES NOT SUPPORT THE ONLINE CONNECTION.',
    'webrtc':'DIRECT CONNECTION FAILED. THIS NETWORK MAY REQUIRE A RELAY SERVER (TURN).',
    'disconnected':'CONNECTION TO THE ONLINE SERVER WAS LOST.'
  };
  onlineStatus(messages[type]||('CONNECTION FAILED ('+type+'). '+(phase==='join'?'CHECK THE CODE AND TRY AGAIN.':'CREATE A NEW ROOM.')));
}
function startOnlineRematch(){
  if(!onlineReady||!peerConn||!peerConn.open){
    onlineStatus('CONNECTION LOST — CREATE A NEW ROOM TO PLAY AGAIN.');
    return;
  }
  playing=false;paused=false;mouseHeld=false;waveBreakUntil=0;reloadUntil=0;
  level=1;hp=100;baseHp=100;ammo=gun().clip;reserve=gun().clip*3;
  configureMap();
  player={...remoteStart[onlineRole]};
  remotePlayer={...remoteStart[onlineRole==='host'?'guest':'host'],hp:100,a:onlineRole==='host'?Math.PI:0};
  enemies=[];enemyBolts=[];lastShot=0;shotFx=null;keys={};
  launch();say('REMATCH — ROUND 1. GOOD LUCK!');
}
function enterOnlineGame(role){
  onlineRole=role;onlineReady=true;level=1;waveBreakUntil=0;reloadUntil=0;hp=100;baseHp=100;
  configureMap();player={...remoteStart[role]};ammo=gun().clip;reserve=gun().clip*3;
  enemies=[];enemyBolts=[];remotePlayer={...remoteStart[role==='host'?'guest':'host'],hp:100,a:role==='host'?Math.PI:0};
  launch();say('ONLINE 1V1 CONNECTED — FIGHT!');
}
function setupConnection(conn,role){
  if(peerConn&&peerConn!==conn){try{conn.close()}catch(e){}return}
  peerConn=conn;
  clearConnectionTimer();
  connectionTimer=setTimeout(()=>{
    if(!onlineReady&&peerConn===conn){
      onlineStatus('CONNECTION TIMED OUT — CHECK THE CODE AND TRY AGAIN.');
      try{conn.close()}catch(e){}
    }
  },20000);
  conn.on('open',()=>{
    clearConnectionTimer();
    onlineStatus('PLAYER CONNECTED — STARTING MATCH');
    if($('roomStatus'))$('roomStatus').textContent='Opponent connected!';
    enterOnlineGame(role);
    sendNet({type:'hello',role});
  });
  conn.on('data',data=>{
    if(!data||typeof data!=='object')return;
    if(data.type==='state'){
      if(!remotePlayer)remotePlayer={x:data.x,y:data.y,a:data.a,hp:data.hp};
      else{remotePlayer.x=data.x;remotePlayer.y=data.y;remotePlayer.a=data.a;remotePlayer.hp=data.hp}
    }else if(data.type==='hit'){
      hp=Math.max(0,hp-(Number(data.damage)||0)*playerDamageMultiplier());hud();
      if(hp<=0){sendNet({type:'won'});finishGameOver('DEFEATED IN ONLINE DUEL')}
    }else if(data.type==='rematch'){
      if(!playing)startOnlineRematch();
    }else if(data.type==='won'){
      finishGameOver('YOU WON THE ONLINE DUEL')
    }else if(data.type==='leave'){
      onlineReady=false;onlineStatus('OPPONENT LEFT THE MATCH');say('OPPONENT DISCONNECTED')
    }
  });
  conn.on('close',()=>{
    clearConnectionTimer();onlineReady=false;
    onlineStatus('CONNECTION CLOSED — CREATE A NEW ROOM OR JOIN AGAIN.');
    if(playing)say('ONLINE CONNECTION LOST');
  });
  conn.on('error',err=>peerErrorMessage(err,'join'));
}
function createRoomAttempt(attempt=0){
  const code=Math.random().toString(36).slice(2,10).toUpperCase();
  const peerId='ironfront-'+String(code||'').toLowerCase();
  onlineStatus('CONNECTING TO ONLINE SERVER...');
  try{peer=new Peer(peerId,peerConfig)}catch(err){onlineStatus('COULD NOT START ONLINE SERVICE. RELOAD THE PAGE.');return}
  const thisPeer=peer;
  thisPeer.on('open',()=>{
    if(peer!==thisPeer)return;
    clearConnectionTimer();
    roomCodeValue=code;$('roomCode').textContent=code;$('roomCreated').classList.remove('hidden');
    // Room creator is host in every online mode, including 1v1.
    onlineRole='host';myPlayerId=thisPeer.id;
    if(onlineMode==='5V5'){
      const pos=teamSpawn(0);teamPlayers[myPlayerId]={id:myPlayerId,name:getLocalPlayerName(),team:'BLUE',x:pos.x,y:pos.y,a:pos.a,hp:100};
      $('roomStatus').textContent='Share this code with 9 friends.';
      onlineStatus('5V5 ROOM READY — WAITING FOR 9 REAL PLAYERS (1/10).');
    }else{
      $('roomStatus').textContent='Room is online. Share this code with one friend.';
      onlineStatus('ROOM READY — SHARE THE CODE NOW.');
    }
  });
  thisPeer.on('connection',conn=>{
    if(peer!==thisPeer){try{conn.close()}catch(e){}return}
    if(isConnectionBanned(conn)){try{conn.close()}catch(e){}onlineStatus('BLOCKED BANNED PLAYER: '+((conn.metadata&&conn.metadata.playerName)||conn.peer));return}
    if(onlineMode==='5V5'){
      if(teamConnections.size>=9){try{conn.close()}catch(e){}return}
      teamConnections.set(conn.peer,conn);
      conn.on('open',()=>{
        const index=teamConnections.size;
        const pos=teamSpawn(index);
        teamPlayers[conn.peer]={id:conn.peer,name:(conn.metadata&&conn.metadata.playerName)||'PLAYER',clientId:(conn.metadata&&conn.metadata.playerIdentity)||'',team:index<5?'BLUE':'RED',x:pos.x,y:pos.y,a:pos.a,hp:100};
        conn.send({type:'teamRoster',players:teamRoster()});
        teamBroadcast({type:'teamRoster',players:teamRoster()});
        onlineStatus('PLAYERS CONNECTED: '+(teamConnections.size+1)+'/10 — WAITING FOR '+(9-teamConnections.size)+' MORE');
        if($('roomStatus'))$('roomStatus').textContent='Players: '+(teamConnections.size+1)+'/10';
        if(teamConnections.size===9&&!teamStarted){
          const roster=teamRoster();teamStarted=true;
          teamBroadcast({type:'teamStart',players:roster});startTeamMatch(roster);
        }
      });
      conn.on('data',data=>hostTeamData(conn,data));
      conn.on('close',()=>{
        teamConnections.delete(conn.peer);
        delete teamPlayers[conn.peer];
        teamBroadcast({type:'teamRoster',players:teamRoster()});
        if($('roomStatus'))$('roomStatus').textContent='Players: '+(teamConnections.size+1)+'/10';
        onlineStatus('A PLAYER DISCONNECTED — PLAYER LIST UPDATED.');
      });
      conn.on('error',err=>peerErrorMessage(err,'host'));
    }else{
      if(peerConn){try{conn.close()}catch(e){}return}
      setupConnection(conn,'host');
    }
  });
  connectionTimer=setTimeout(()=>{if(peer===thisPeer&&!thisPeer.open&&!roomCodeValue){peer=null;try{thisPeer.destroy()}catch(e){}onlineStatus('ONLINE SERVER DID NOT RESPOND — TRY CREATE ROOM AGAIN.')}},18000);
  thisPeer.on('error',err=>{
    if(peer!==thisPeer)return;
    clearConnectionTimer();
    if(err&&err.type==='unavailable-id'&&attempt<4){
      try{thisPeer.destroy()}catch(e){}
      peer=null;createRoomAttempt(attempt+1);return;
    }
    peerErrorMessage(err,'host');
  });
}
async function createOnlineRoom(){
  if(typeof Peer==='undefined'){onlineStatus('ONLINE SERVICE FAILED TO LOAD — REFRESH THE PAGE.');return}
  if(!turnConfigured)onlineStatus('TRYING DIRECT CONNECTION. IF IT FAILS, LOAD TURN RELAY BELOW.');
  closeOnline();show('online');onlineStatus(turnConfigured?'PREPARING PRIVATE ROOM WITH TURN RELAY...':'TRYING DIRECT CONNECTION — TURN SETUP IS AVAILABLE BELOW.');
  $('roomCode').textContent='WAIT...';$('roomStatus').textContent='Waiting for online server confirmation...';
  $('roomCreated').classList.remove('hidden');
  createRoomAttempt();
}
async function joinOnlineRoom(){
  if(typeof Peer==='undefined'){onlineStatus('ONLINE SERVICE FAILED TO LOAD — REFRESH THE PAGE.');return}
  if(!turnConfigured)onlineStatus('TRYING DIRECT CONNECTION. IF IT FAILS, LOAD TURN RELAY BELOW.');
  const code=$('joinCode').value.trim().toUpperCase();
  if(!/^[A-Z0-9]{8}$/.test(code)){onlineStatus('ENTER THE FULL 8-CHARACTER ROOM CODE.');return}
  closeOnline();show('online');$('roomCreated').classList.add('hidden');
  onlineStatus('CONNECTING TO ROOM '+code+'...');
  try{peer=new Peer(peerConfig)}catch(err){onlineStatus('COULD NOT START ONLINE SERVICE. RELOAD THE PAGE.');return}
  const thisPeer=peer;
  thisPeer.on('open',()=>{
    if(peer!==thisPeer)return;
    clearConnectionTimer();
    onlineStatus('ROOM FOUND — CONNECTING TO PLAYER...');
    const conn=thisPeer.connect('ironfront-'+code.toLowerCase(),{reliable:true,metadata:{game:'IRON FRONT',mode:onlineMode,playerName:getLocalPlayerName(),playerIdentity:getPersistentPlayerIdentity()}});
    if(onlineMode==='5V5'){
      peerConn=conn;onlineRole='guest';
      conn.on('open',()=>onlineStatus('CONNECTED — WAITING FOR 10 PLAYERS...'));
      conn.on('data',teamClientData);
      conn.on('close',()=>{onlineReady=false;onlineStatus('HOST CONNECTION CLOSED — RETURN TO MENU')});
      conn.on('error',err=>peerErrorMessage(err,'join'));
    }else setupConnection(conn,'guest');
  });
  connectionTimer=setTimeout(()=>{if(peer===thisPeer&&!thisPeer.open){peer=null;try{thisPeer.destroy()}catch(e){}onlineStatus('ONLINE SERVER DID NOT RESPOND — REFRESH AND TRY AGAIN.')}},18000);
  thisPeer.on('error',err=>{
    if(peer!==thisPeer)return;
    clearConnectionTimer();
    peerErrorMessage(err,'join');
  });
}
$('onlinePlay').onclick=()=>{onlineMode='DUEL';$('onlineTitle').textContent='1V1 PRIVATE MATCH';$('onlineIntro').textContent="Create a room and share its code, or enter your friend's code to join.";show('online');onlineStatus('CREATE A ROOM OR JOIN WITH A CODE')};
$('teamPlay').onclick=()=>{onlineMode='5V5';$('onlineTitle').textContent='5V5 TEAM MATCH';$('onlineIntro').textContent='Real players only: 5 BLUE vs 5 RED. The match starts when all 10 players join.';show('online');onlineStatus('CREATE OR JOIN A 5V5 ROOM')};
$('onlineBack').onclick=()=>{closeOnline();show('menu')};
$('createRoom').onclick=createOnlineRoom;
$('joinRoom').onclick=joinOnlineRoom;
$('loadTurn').onclick=loadTurnRelay;
$('copyRoomCode').onclick=()=>{if(!roomCodeValue)return;if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(roomCodeValue).then(()=>onlineStatus('ROOM CODE COPIED — SEND IT TO YOUR FRIEND.')).catch(()=>onlineStatus('SELECT THE CODE AND COPY IT MANUALLY.'))}else onlineStatus('SELECT THE CODE AND COPY IT MANUALLY.')};

const guns=[{name:'PISTOL',cost:0,damage:25,clip:12,rate:330},{name:'AK-47',cost:650,damage:22,clip:30,rate:125},{name:'DESERT EAGLE',cost:900,damage:60,clip:7,rate:470},{name:'MACHINE GUN',cost:1600,damage:18,clip:100,rate:45},{name:'PULSE RIFLE',cost:99999999,damage:32,clip:42,rate:170},{name:'NOVA BLASTER',cost:99999999,damage:17,clip:72,rate:68},{name:'ION CANNON',cost:99999999,damage:52,clip:10,rate:420},{name:'ARC CASTER',cost:99999999,damage:39,clip:24,rate:240}];
const vests=[{name:'LIGHT VEST',cost:300,protection:15},{name:'REINFORCED VEST',cost:700,protection:30},{name:'HEAVY ARMOR',cost:1200,protection:50}];
let owned=['PISTOL'];
let storeOwned=[];
let ownedPowers=[];
let equippedPower='NONE';
let powerCooldownUntil=0,phaseUntil=0,gravityUntil=0,empUntil=0,fortifyUntil=0;
let adminGodModeEnabled=false;
let equippedSkin={weapon:'DEFAULT',armor:'DEFAULT'};
let equippedStoreTheme='DEFAULT';
let equippedStoreKnife='DEFAULT';
let knifePowerUntil=0,knifePowerCooldownUntil=0;
const storeThemePresets={
  DEFAULT:{gold:'#d5a847',line:'#2b3b43',panel:'#121b21',bg:'#090e12'},
  NEON:{gold:'#55d9ff',line:'#23627a',panel:'#0c2532',bg:'#07121c'},
  EMBER:{gold:'#ff9a62',line:'#70412e',panel:'#281812',bg:'#160c09'},
  FOREST:{gold:'#b2d58a',line:'#3c674b',panel:'#14251a',bg:'#09130d'},
  ROYAL:{gold:'#d2a8ff',line:'#654b85',panel:'#21152d',bg:'#100b18'},
  DESERT:{gold:'#dfbd78',line:'#80643d',panel:'#2b2113',bg:'#171107'},
  ARCTIC:{gold:'#a9e4f1',line:'#477d91',panel:'#142832',bg:'#08141a'},
  SUNSET:{gold:'#ff9db4',line:'#874f6a',panel:'#2a1722',bg:'#150b13'},
  CYBER:{gold:'#a6ff85',line:'#477c48',panel:'#142515',bg:'#071309'},
  MONO:{gold:'#e2e6e8',line:'#657077',panel:'#20272b',bg:'#0b0e10'},
  OCEAN:{gold:'#76b9ff',line:'#365f90',panel:'#15243a',bg:'#080f1e'}
};
function applyStoreTheme(){
  const theme=storeThemePresets[equippedStoreTheme]||storeThemePresets.DEFAULT;
  const root=document.documentElement;
  root.style.setProperty('--gold',theme.gold);
  root.style.setProperty('--line',theme.line);
  root.style.setProperty('--panel',theme.panel);
  root.style.setProperty('--bg',theme.bg);
}

const SAVE_KEY='ironfront-save-v1';
const ADMIN_POWER_IDS=['AEGIS','OVERDRIVE','RAPID','MEDIC','PHASE','GRAVITY','STASIS','REPAIR','EMP','FORTIFY'];
function loadProgress(){
  try{const data=JSON.parse(localStorage.getItem(SAVE_KEY)||'{}');
    if(Number.isFinite(data.coins))coins=Math.max(0,data.coins);
    if(Array.isArray(data.owned))owned=[...new Set(['PISTOL',...data.owned])];
    if(Array.isArray(data.storeOwned))storeOwned=[...new Set(data.storeOwned)];
    if(Array.isArray(data.ownedPowers))ownedPowers=[...new Set(data.ownedPowers)];
    if(typeof data.equippedPower==='string'&&ADMIN_POWER_IDS.includes(data.equippedPower))equippedPower=data.equippedPower;
    if(data.equippedSkin&&typeof data.equippedSkin==='object')equippedSkin={...equippedSkin,...data.equippedSkin};
    if(typeof data.equippedStoreTheme==='string'&&storeThemePresets[data.equippedStoreTheme])equippedStoreTheme=data.equippedStoreTheme;
    if(typeof data.equippedStoreKnife==='string')equippedStoreKnife=data.equippedStoreKnife;
    if(Number.isFinite(data.armor))armor=data.armor;
    if(typeof data.weapon==='string'&&owned.includes(data.weapon))weapon=data.weapon;
  }catch(e){}
}
function saveProgress(){
  try{localStorage.setItem(SAVE_KEY,JSON.stringify({coins,owned,storeOwned,ownedPowers,equippedPower,equippedSkin,equippedStoreTheme,equippedStoreKnife,armor,weapon}))}catch(e){}
}

window.ironFrontAdminApi={
  grantAllPowers:function(){
    ownedPowers=[...new Set([...ownedPowers,...ADMIN_POWER_IDS])];
    owned=[...new Set([...owned,'PISTOL',...guns.map(item=>item.name)])];
    const allStoreItems=['NEON','EMBER','FOREST','ROYAL','DESERT','ARCTIC','SUNSET','CYBER','MONO','OCEAN','PULSE_RIFLE','NOVA_BLASTER','ION_CANNON','ARC_CASTER','ENERGY_VEST','TITAN_EXO','PHASE_SUIT','KNIFE_CARBON','KNIFE_ARCTIC','KNIFE_EMBER',...ADMIN_POWER_IDS];
    storeOwned=[...new Set([...storeOwned,...allStoreItems])];
    coins=Math.max(coins,999999999);
    equippedPower='GRAVITY';
    powerCooldownUntil=0;phaseUntil=0;gravityUntil=0;empUntil=0;fortifyUntil=0;
    saveProgress();hud();
    if(playing)say('ALL ITEMS AND ADMIN POWERS UNLOCKED — GRAVITY EQUIPPED');
    return {powers:[...ownedPowers],items:[...storeOwned],equipped:equippedPower,coins:coins};
  },
  equipPower:function(power){
    if(!ADMIN_POWER_IDS.includes(power))return false;
    if(!ownedPowers.includes(power))ownedPowers.push(power);
    equippedPower=power;powerCooldownUntil=0;phaseUntil=0;gravityUntil=0;empUntil=0;fortifyUntil=0;saveProgress();hud();
    if(playing)say(power+' EQUIPPED — PRESS Q OR USE POWER BUTTON');
    return true;
  },
  addCredits:function(amount){const value=Math.max(0,Number(amount)||0);coins+=value;saveProgress();hud();return coins;},
  setGodMode:function(enabled){adminGodModeEnabled=!!enabled;if(playing)say('ADMIN INVULNERABILITY '+(adminGodModeEnabled?'ON':'OFF'));return adminGodModeEnabled;},
  recover:function(){hp=100;baseHp=100;armor=Math.max(armor,70);ammo=gun().clip;reserve=Math.max(reserve,gun().clip*3);saveProgress();hud();if(playing)say('ADMIN RECOVERY — PLAYER, ARMOR AND BASE RESTORED');return true;},
  banPlayer:function(peerId){return banPeerById(peerId);},
  unbanPlayer:function(peerId){return unbanPeerById(peerId);},
  getModerationState:function(){return getModerationState();},
  getState:function(){return {ownedPowers:[...ownedPowers],equippedPower:equippedPower,playing:playing};}
};
loadProgress();
// One-time reset: restore the original dark-and-gold menu palette after the store theme test.
try{
  const originalPaletteResetKey='ironfront-original-palette-reset-v1';
  if(!localStorage.getItem(originalPaletteResetKey)){
    equippedStoreTheme='DEFAULT';
    localStorage.setItem(originalPaletteResetKey,'1');
    saveProgress();
  }
}catch(e){
  equippedStoreTheme='DEFAULT';
  saveProgress();
}
applyStoreTheme();
function buildMap(layout){
  const size=24;
  const g=Array.from({length:size},(_,y)=>Array.from({length:size},(_,x)=>(x===0||y===0||x===size-1||y===size-1)?'1':'0'));
  const block=(x1,y1,x2,y2,material='1')=>{for(let y=y1;y<=y2;y++)for(let x=x1;x<=x2;x++)g[y][x]=material};
  const open=(x,y)=>{g[y][x]='0'};
  if(layout==='ATTACK'){
    block(4,3,8,7,'1');g[7][6]='0';
    block(15,3,20,7,'2');g[7][17]='0';
    block(4,16,8,20,'2');g[16][6]='0';
    block(15,16,20,20,'3');g[16][17]='0';
    block(2,5,3,7,'3');g[7][2]='0';block(20,5,21,7,'1');g[7][20]='0';
    block(2,16,3,18,'1');g[17][3]='0';block(20,16,21,18,'2');g[17][20]='0';
    block(9,8,9,9,'2');block(14,8,14,9,'3');block(9,14,10,14,'1');
    block(13,14,14,14,'2');block(6,10,7,10,'3');block(17,12,18,12,'1');block(11,4,12,5,'3');
    for(let x=1;x<23;x++){open(x,11);open(x,12)}
    for(let y=1;y<23;y++){open(11,y);open(12,y)}
    block(4,3,8,7,'1');g[7][6]='0';block(15,3,20,7,'2');g[7][17]='0';
    block(4,16,8,20,'2');g[16][6]='0';block(15,16,20,20,'3');g[16][17]='0';
    block(8,9,9,9,'2');block(14,14,15,14,'3');
  }else if(layout==='ADVANCE'){
    // Open desert highway with staggered ruins and rock-cut passages
    block(3,3,7,7,'3');block(11,2,13,6,'2');block(17,3,21,7,'1');
    block(2,16,6,20,'2');block(9,17,13,20,'3');block(17,16,21,20,'2');
    block(8,8,9,9,'3');block(14,14,15,15,'1');
    block(5,9,6,9,'2');block(17,9,19,9,'3');
    for(let x=1;x<23;x++){open(x,10);open(x,11);open(x,12);open(x,13)}
    // Narrow side cuts around the abandoned structures
    open(7,6);open(13,6);open(17,7);open(6,16);open(13,17);open(17,16);
  }else if(layout==='DEFENSE'){
    // Fortified headquarters on the east, with a protected entrance
    block(16,7,22,17,'1');open(16,11);open(16,12);
    block(18,8,19,10,'2');block(20,14,21,15,'2');
    block(17,8,17,9,'3');block(17,15,17,16,'3');
    block(3,3,7,6,'2');open(5,6);
    block(3,17,7,20,'3');open(5,17);
    block(9,3,12,5,'1');open(10,5);
    block(9,18,12,20,'2');open(10,18);
    block(7,9,8,10,'3');block(7,14,8,14,'1');
    for(let x=1;x<16;x++){open(x,11);open(x,12)}
  }else if(layout==='SURVIVAL'){
    // Overgrown woodland with ruined shelters and broken stone walls
    block(5,4,7,6,'3');open(6,6);
    block(16,3,19,6,'1');open(17,6);
    block(4,16,8,19,'2');open(6,16);
    block(16,16,19,20,'3');open(17,16);
    block(10,5,11,7,'2');block(12,16,13,18,'1');
    block(8,10,9,10,'3');block(14,13,15,13,'2');
    block(3,9,4,9,'1');block(19,10,20,10,'3');
    for(let x=1;x<23;x++){if(x!==5&&x!==18){open(x,11);open(x,12)}}
    for(let y=1;y<23;y++){open(11,y);open(12,y)}
  }else if(layout==='BATTLE ROYALE'){
    // Dense town block with narrow alleys, courtyards and storefront rows
    block(3,3,7,7,'1');open(5,7);
    block(9,2,14,6,'2');open(11,6);
    block(17,3,21,7,'3');open(19,7);
    block(3,16,7,20,'2');open(5,16);
    block(9,17,14,21,'3');open(11,17);
    block(17,16,21,20,'1');open(19,16);
    block(2,8,4,9,'3');block(19,9,21,10,'2');
    block(7,9,8,10,'1');block(15,13,16,14,'2');
    block(8,14,9,15,'3');block(14,8,15,9,'1');
    for(let x=1;x<23;x++){open(x,11);open(x,12)}
    for(let y=1;y<23;y++){open(11,y);open(12,y)}
  }else if(layout==='STORY'){
    // Open-city layout: broad connected avenues, large public squares and
    // separated building clusters. The center is deliberately kept unobstructed.
    block(2,2,5,5,'1');block(7,2,9,4,'2');block(11,2,13,4,'3');
    block(17,2,20,5,'2');block(21,3,21,6,'1');
    block(2,8,4,10,'3');block(6,8,7,9,'1');
    block(17,8,18,9,'2');block(20,8,21,10,'3');
    block(2,14,4,16,'2');block(6,15,7,16,'3');
    block(17,15,18,16,'1');block(20,14,21,16,'2');
    block(2,19,5,21,'3');block(7,20,9,21,'1');
    block(11,20,13,21,'2');block(17,19,20,21,'1');
    // Secondary streets form a walkable grid around the central civic plaza.
    for(let x=1;x<23;x++){open(x,6);open(x,7);open(x,11);open(x,12);open(x,17);open(x,18)}
    for(let y=1;y<23;y++){open(5,y);open(6,y);open(10,y);open(11,y);open(12,y);open(16,y);open(17,y)}
    // Open green and pedestrian squares; keep the player spawn clear.
    for(let y=8;y<=10;y++)for(let x=8;x<=9;x++)open(x,y);
    for(let y=14;y<=16;y++)for(let x=8;x<=9;x++)open(x,y);
    for(let y=8;y<=10;y++)for(let x=13;x<=15;x++)open(x,y);
    for(let y=14;y<=16;y++)for(let x=13;x<=15;x++)open(x,y);
  }
  if(layout==='STORY'){
    // Large connected campaign city: preserve the original downtown at the
    // center, then generate outer districts, parks and a continuous avenue grid.
    const base=g.map(row=>row.slice());
    const size=100,expanded=Array.from({length:size},(_,y)=>Array.from({length:size},(_,x)=>(x===0||y===0||x===size-1||y===size-1)?'1':'0'));
    const offset=38;
    for(let y=0;y<base.length;y++)for(let x=0;x<base[y].length;x++)expanded[y+offset][x+offset]=base[y][x];
    const lanes=[7,8,19,20,31,32,43,44,55,56,67,68,79,80,91,92];
    for(const lane of lanes)for(let n=1;n<size-1;n++){expanded[lane][n]='0';expanded[n][lane]='0';}
    // Fill the city with varied building footprints. Every district cell has
    // open space around its structures so streets remain connected.
    for(let by=2,cellY=0;by<96;by+=12,cellY++){
      for(let bx=2,cellX=0;bx<96;bx+=12,cellX++){
        const seed=(cellX*37+cellY*71+cellX*cellY*13)%11;
        if(seed===0||seed===6)continue; // parks and civic squares
        const material=['1','2','3'][seed%3];
        const w=4+(seed%4),d=4+((seed*3)%4);
        for(let yy=by;yy<Math.min(by+d,by+9);yy++)
          for(let xx=bx;xx<Math.min(bx+w,bx+9);xx++)expanded[yy][xx]=material;
        expanded[by+d-1][bx+Math.floor(w/2)]='0';
        if(seed===3||seed===8){
          const x2=bx+6,y2=by+5;
          for(let yy=y2;yy<y2+3;yy++)for(let xx=x2;xx<x2+3;xx++)expanded[yy][xx]=['3','2','1'][seed%3];
          expanded[y2+2][x2+1]='0';
        }
      }
    }
    // Four large green/civic areas break up the building grid.
    for(const [px,py,w,h] of [[23,11,7,7],[71,23,7,7],[11,71,7,7],[71,71,7,7]]){
      for(let yy=py;yy<py+h;yy++)for(let xx=px;xx<px+w;xx++)expanded[yy][xx]='0';
    }
    // Re-open every road and the one-tile pavements beside it AFTER parcel
    // generation. Previously, a building footprint could overwrite a lane.
    const streetStarts=[7,19,31,43,55,67,79,91];
    for(const start of streetStarts){
      for(const offset of [-1,0,1,2]){
        const lane=start+offset;
        if(lane<1||lane>=size-1)continue;
        for(let n=1;n<size-1;n++){expanded[lane][n]='0';expanded[n][lane]='0';}
      }
    }
    g.length=0;expanded.forEach(row=>g.push(row));
  }
  return g.map(row=>row.join(''));
}
let map=buildMap('ATTACK');
let currentTheme={label:'INDUSTRIAL YARD',sky:['#142533','#506d78','#a9b5a7'],haze:'#c0c3ae66',skyline:'#263c3c',road:[65,72,68],ground:[117,119,105],grass:[69,83,58],roadAxis:'cross'};
let scenery=[];
const spawnPoints={'ATTACK':{x:2.5,y:11.5,a:0},'ADVANCE':{x:2.5,y:11.5,a:0},'DEFENSE':{x:12.5,y:11.5,a:0},'SURVIVAL':{x:2.5,y:11.5,a:0},'BATTLE ROYALE':{x:11.5,y:12.5,a:-Math.PI/2}};
const gun=()=>guns.find(g=>g.name===weapon);
function playerDamageMultiplier(){
  const now=performance.now();
  if(adminGodModeEnabled||now<phaseUntil)return 0;
  const knifeShield=knifeSelected&&equippedStoreKnife==='ARCTIC'&&now<knifePowerUntil?50:0;
  const temporaryShield=now<fortifyUntil?65:0;
  const reduction=Math.min(90,Math.max(0,armor)+(equippedPower==='AEGIS'?25:0)+knifeShield+temporaryShield);
  return Math.max(.1,1-reduction/100);
}
function activateEquippedPower(){
  if(!playing||paused){say('START A MATCH TO USE YOUR POWER');return}
  if(knifeSelected&&equippedStoreKnife!=='DEFAULT'){
    const now=performance.now();
    if(now<knifePowerCooldownUntil){say('KNIFE POWER RECHARGING');return}
    let target=null;
    enemies.forEach(e=>{const d=Math.hypot(e.x-player.x,e.y-player.y),a=Math.atan2(e.y-player.y,e.x-player.x),diff=Math.abs(angleDiff(a,player.a));if(d<9&&diff<.24&&!blocked(player.x,player.y,e.x,e.y)&&(!target||d<Math.hypot(target.x-player.x,target.y-player.y)))target=e});
    if(equippedStoreKnife==='CARBON'){knifePowerCooldownUntil=now+12000;if(target){target.hp-=55;shotFx={until:now+220,target:{x:target.x,y:target.y}};}say(target?'SHADOW SLASH — 55 DAMAGE':'SHADOW SLASH FIRED')}
    else if(equippedStoreKnife==='ARCTIC'){knifePowerCooldownUntil=now+15000;if(target){target.hp-=40;target.speed*=.55;target.slowUntil=now+3500;shotFx={until:now+300,target:{x:target.x,y:target.y}};}say(target?'FROST SHOT — 40 DAMAGE + SLOW':'FROST SHOT FIRED')}
    else if(equippedStoreKnife==='EMBER'){knifePowerCooldownUntil=now+18000;if(target){target.hp-=65;shotFx={until:now+350,target:{x:target.x,y:target.y}};}say(target?'PHOENIX FIRE — 65 DAMAGE':'PHOENIX FIRE FIRED')}
    if(target&&target.hp<=0){coins+=target.boss?500:100;enemies=enemies.filter(e=>e!==target);say(target.boss?'BOSS DEFEATED +500 CREDITS':'ENEMY DEFEATED +100 CREDITS');if(!enemies.length)beginNextWave()}
    hud();return;
  }
  const now=performance.now();
  if(equippedPower==='AEGIS'){say('AEGIS ACTIVE — DAMAGE REDUCED BY 25%');return}
  if(equippedPower==='OVERDRIVE'){say('OVERDRIVE ACTIVE — MOVE 22% FASTER');return}
  if(equippedPower==='RAPID'){say('RAPID CHARGE ACTIVE — FIRE RATE BOOSTED');return}
  if(now<powerCooldownUntil){say('POWER RECHARGING — '+Math.ceil((powerCooldownUntil-now)/1000)+'s');return}
  if(equippedPower==='MEDIC'){
    if(hp>=100){say('HEALTH IS ALREADY FULL');return}
    hp=Math.min(100,hp+35);powerCooldownUntil=now+30000;say('MEDIC PULSE — +35 HEALTH');
  }else if(equippedPower==='PHASE'){
    phaseUntil=now+5000;powerCooldownUntil=now+25000;say('PHASE SHIELD — DAMAGE BLOCKED FOR 5 SECONDS');
  }else if(equippedPower==='GRAVITY'){
    gravityUntil=now+7000;powerCooldownUntil=now+28000;say('GRAVITY WAVE — HOSTILES SLOWED FOR 7 SECONDS');
  }else if(equippedPower==='STASIS'){
    enemies.forEach(e=>{e.stasisUntil=now+4000});
    enemyBolts=[];powerCooldownUntil=now+32000;say('STASIS FIELD — HOSTILES PAUSED FOR 4 SECONDS');
  }else if(equippedPower==='REPAIR'){
    hp=Math.min(100,hp+50);baseHp=Math.min(100,baseHp+50);powerCooldownUntil=now+30000;say('REPAIR PULSE — PLAYER AND BASE RESTORED');
  }else if(equippedPower==='EMP'){
    empUntil=now+6000;enemyBolts=[];powerCooldownUntil=now+30000;say('EMP BURST — ENEMY PROJECTILES DISABLED FOR 6 SECONDS');
  }else if(equippedPower==='FORTIFY'){
    fortifyUntil=now+8000;powerCooldownUntil=now+34000;say('FORTIFY — DAMAGE REDUCED FOR 8 SECONDS');
  }else{say('NO POWER EQUIPPED — OPEN ADMIN AND EQUIP ONE')}
  hud();
}
function show(id){if(id!=='login'&&id!=='admin'&&id!=='menu'&&!window.ironFrontLoginComplete&&!window.ironFrontGuestAdminMode)id='login';['login','menu','admin','account','online','shop','game','bus','gameover','adminBilliardsRoom','adminPingPongRoom'].forEach(x=>$(x).classList.toggle('hidden',x!==id));if(id==='gameover'){$('gameover').classList.remove('hidden');$('gameover').scrollIntoView({block:'center',behavior:'instant'})}}
function say(s){$('message').textContent=s}
function hud(){
  $('coins').textContent=coins;$('gameCoins').textContent=coins;$('level').textContent=level;
  $('hp').textContent=Math.max(0,Math.ceil(hp));$('ammo').textContent=ammo+'/∞';
  if($('enemyCount'))$('enemyCount').textContent=enemies.length;
  if($('powerName'))$('powerName').textContent=equippedPower;
  if($('waveHeadline')){
    const mission=mode==='STORY'&&typeof storyMissions!=='undefined'?storyMissions[Math.max(0,Math.min(59,level-1))]:null;
    $('waveHeadline').textContent=mode==='STORY'?'MISSION '+String(level).padStart(2,'0')+' · '+(mission?mission[0]:'OPERATION IRON DAWN'):'WAVE '+level;
  }
  if($('waveDetail')){
    const seconds=waveBreakUntil?Math.max(0,Math.ceil((waveBreakUntil-performance.now())/1000)):0;
    const mission=mode==='STORY'&&typeof storyMissions!=='undefined'?storyMissions[Math.max(0,Math.min(59,level-1))]:null;
    $('waveDetail').textContent=waveBreakUntil?'NEXT MISSION IN '+seconds+'s':mode==='STORY'?(mission?mission[1]+' · ':'')+enemies.length+' HOSTILES LEFT':enemies.length+' HOSTILES REMAINING';
    $('waveStatus').classList.toggle('intermission',!!waveBreakUntil);
  }
}
function wall(x,y){let a=Math.floor(x),b=Math.floor(y);return b<0||b>=map.length||a<0||a>=map[0].length||map[b][a]!=='0'}
const sceneryByMode={
  'ATTACK':[
    {x:2.7,y:8.6,type:'lamp'},{x:21.2,y:8.7,type:'lamp'},{x:3.3,y:14.5,type:'lamp'},{x:20.7,y:14.2,type:'lamp'},
    {x:9.8,y:3.2,type:'tree'},{x:13.4,y:3.3,type:'tree'},{x:9.7,y:20.8,type:'tree'},{x:13.7,y:20.8,type:'tree'},
    {x:3.4,y:10.1,type:'barrel'},{x:3.8,y:10.8,type:'barrel'},{x:20.4,y:10.1,type:'barrel'},{x:20.1,y:10.8,type:'barrel'},
    {x:9.3,y:10.2,type:'crate'},{x:9.9,y:10.2,type:'crate'},{x:14.1,y:13.7,type:'crate'},{x:15,y:13.7,type:'crate'},
    {x:7.1,y:9.7,type:'barrier'},{x:16.8,y:14.8,type:'barrier'},{x:5.2,y:10,type:'barrier'},{x:18.7,y:13.6,type:'barrier'},
    {x:2.8,y:4.2,type:'bush'},{x:3.4,y:4.3,type:'bush'},{x:20.3,y:4.3,type:'bush'},{x:21,y:4.2,type:'bush'}
  ],
  'ADVANCE':[
    {x:2.8,y:8.5,type:'cactus'},{x:5,y:8.6,type:'rock'},{x:8,y:14.8,type:'rock'},{x:10,y:8.4,type:'sandbag'},
    {x:14,y:15.2,type:'rock'},{x:16,y:8.6,type:'cactus'},{x:20.8,y:8.4,type:'cactus'},
    {x:3,y:14.8,type:'barrel'},{x:6.8,y:14.7,type:'barrier'},{x:12,y:15.2,type:'barrel'},
    {x:18.5,y:14.8,type:'sandbag'},{x:21,y:14.6,type:'rock'},{x:8.8,y:3.2,type:'bush'},{x:15,y:20.8,type:'bush'}
  ],
  'DEFENSE':[
    {x:14.8,y:8.2,type:'sandbag'},{x:14.8,y:9.2,type:'sandbag'},{x:15,y:14.2,type:'sandbag'},
    {x:18.4,y:11,type:'crate'},{x:20.4,y:12.8,type:'barrel'},{x:17.5,y:14.2,type:'barrier'},
    {x:2.3,y:8.2,type:'lamp'},{x:13.8,y:8.1,type:'lamp'},{x:13.8,y:15.1,type:'lamp'},
    {x:8.5,y:7.2,type:'crate'},{x:8.5,y:16.3,type:'crate'},{x:5,y:9.2,type:'barrier'},{x:5,y:14.5,type:'barrier'}
  ],
  'SURVIVAL':[
    {x:3.4,y:7.8,type:'tree'},{x:5.1,y:8.2,type:'tree'},{x:7.8,y:3.4,type:'tree'},{x:9,y:4.1,type:'bush'},
    {x:14.5,y:3.2,type:'tree'},{x:20.2,y:8.3,type:'tree'},{x:21,y:9.4,type:'bush'},
    {x:3.1,y:15.2,type:'tree'},{x:8.8,y:17.4,type:'tree'},{x:9.5,y:19,type:'bush'},
    {x:14.2,y:20.4,type:'tree'},{x:20.5,y:15.5,type:'tree'},{x:21,y:19.6,type:'tree'},
    {x:4,y:11,type:'rock'},{x:8.5,y:12.9,type:'stump'},{x:15.1,y:10.4,type:'rock'},{x:17,y:13.8,type:'stump'},
    {x:6,y:13.4,type:'bush'},{x:18.8,y:5.3,type:'bush'},{x:12.8,y:8.4,type:'rock'}
  ],
  'BATTLE ROYALE':[
    {x:2.6,y:9.6,type:'lamp'},{x:7.8,y:8.6,type:'crate'},{x:8.8,y:13.8,type:'barrel'},
    {x:14.9,y:10.2,type:'barrel'},{x:15.8,y:15,type:'crate'},{x:21.1,y:9.6,type:'lamp'},
    {x:2.6,y:14.5,type:'barrier'},{x:7.6,y:15.3,type:'barrier'},{x:16.1,y:8.7,type:'barrier'},
    {x:20.9,y:14.6,type:'lamp'},{x:8.3,y:3.1,type:'bush'},{x:15.7,y:20.8,type:'bush'},
    {x:2.5,y:20.5,type:'barrel'},{x:21,y:20.5,type:'crate'}
  ],
  'STORY':[
    {x:7.8,y:10.2,type:'lamp'},{x:15.5,y:10.2,type:'lamp'},
    {x:8.1,y:13.7,type:'barrier'},{x:15.8,y:13.7,type:'barrier'},
    {x:3.1,y:13.9,type:'crate'},{x:20.1,y:13.8,type:'barrel'},
    {x:8.2,y:16.5,type:'bush'},{x:15.8,y:16.5,type:'bush'},
    {x:7.7,y:7.1,type:'lamp'},{x:15.7,y:7.2,type:'lamp'},
    {x:2.4,y:10.1,type:'barrel'},{x:21.2,y:10.2,type:'crate'}
  ]
};
const themes={
  'ATTACK':{label:'INDUSTRIAL YARD',sky:['#142533','#506d78','#a9b5a7'],haze:'#c0c3ae66',skyline:'#263c3c',road:[65,72,68],ground:[117,119,105],grass:[69,83,58],roadAxis:'cross'},
  'ADVANCE':{label:'DUST ROAD',sky:['#263b4a','#8c785f','#d2b98d'],haze:'#e4c9a066',skyline:'#685640',road:[104,91,73],ground:[159,137,103],grass:[111,117,76],roadAxis:'horizontal'},
  'DEFENSE':{label:'FORTIFIED OUTPOST',sky:['#101f27','#526b67','#a6b49d'],haze:'#bdc6a766',skyline:'#33483e',road:[61,72,65],ground:[105,116,94],grass:[73,94,65],roadAxis:'horizontal'},
  'SURVIVAL':{label:'OVERGROWN WOODLAND',sky:['#14282d','#607b70','#b0bda0'],haze:'#c8d1ad66',skyline:'#263e2c',road:[81,89,69],ground:[96,112,78],grass:[55,89,52],roadAxis:'none'},
  'BATTLE ROYALE':{label:'ABANDONED TOWN',sky:['#192838','#72818a','#c1b89f'],haze:'#d1c8b266',skyline:'#3b4648',road:[73,79,77],ground:[124,119,105],grass:[82,97,69],roadAxis:'cross'},
  'STORY':{label:'OPEN CITY DISTRICT',sky:['#101d2a','#617783','#c3c0ad'],haze:'#d6d0bd77',skyline:'#303e45',road:[57,65,67],ground:[113,113,103],grass:[70,83,68],roadAxis:'cross'}
};
function configureMap(){
  // Story gets its own connected urban district; other modes keep their original arenas.
  const mapMode=mode==='STORY'?'STORY':(mode==='DUEL'||mode==='5V5'?'ATTACK':mode);
  map=buildMap(mapMode);
  currentTheme=themes[mapMode]||themes.ATTACK;
  scenery=(sceneryByMode[mapMode]||sceneryByMode.ATTACK).filter(p=>!wall(p.x,p.y));
}
function free(x,y,r=.18){return !wall(x-r,y-r)&&!wall(x+r,y-r)&&!wall(x-r,y+r)&&!wall(x+r,y+r)}
function blocked(x1,y1,x2,y2){let d=Math.hypot(x2-x1,y2-y1),n=Math.ceil(d*12);for(let i=1;i<n;i++){let t=i/n;if(wall(x1+(x2-x1)*t,y1+(y2-y1)*t))return true}return false}
function openShop(type){$('shopTitle').textContent=type==='WEAPON'?'WEAPON ARMORY':'ARMOR SHOP';let arr=type==='WEAPON'?guns:vests;$('items').innerHTML='';arr.forEach(it=>{let el=document.createElement('article');el.className='item';let desc=type==='WEAPON'?it.damage+' damage · '+it.clip+' round magazine · 100% durability':'Damage reduction: '+it.protection+'%';let has=type==='WEAPON'?owned.includes(it.name):armor===it.protection;el.innerHTML='<h3>'+it.name+'</h3><p>'+desc+'</p><div class="price">'+(it.cost===0?'FREE':it.cost+' CREDITS')+'</div>';let b=document.createElement('button');b.textContent=has?'EQUIPPED':type==='WEAPON'?'BUY / EQUIP':'BUY / EQUIP';b.onclick=()=>{if(has){say('Already equipped.');return}if(coins<it.cost){say('NOT ENOUGH CREDITS');return}coins-=it.cost;if(type==='WEAPON'){owned.push(it.name);weapon=it.name;ammo=it.clip;reserve=it.clip*3}else armor=it.protection;hud();say(it.name+' EQUIPPED');openShop(type)};el.append(b);$('items').append(el)});show('shop');hud()}
$('weapons').onclick=()=>openShop('WEAPON');$('armor').onclick=()=>openShop('ARMOR');$('back').onclick=()=>show('menu');
function openRealStore(){
  const products=[
    {type:'theme',name:'Menu Theme · Neon Grid',desc:'Blue neon interface colors.',price:'R$ 7,90',key:'NEON'},
    {type:'theme',name:'Menu Theme · Ember',desc:'Orange and charcoal interface colors.',price:'R$ 8,90',key:'EMBER'},
    {type:'theme',name:'Menu Theme · Forest',desc:'Green forest interface colors.',price:'R$ 8,90',key:'FOREST'},
    {type:'theme',name:'Menu Theme · Royal Violet',desc:'Violet interface colors.',price:'R$ 9,90',key:'ROYAL'},
    {type:'theme',name:'Menu Theme · Desert Dusk',desc:'Sand and bronze interface colors.',price:'R$ 9,90',key:'DESERT'},
    {type:'theme',name:'Menu Theme · Arctic Sky',desc:'Ice-blue interface colors.',price:'R$ 9,90',key:'ARCTIC'},
    {type:'theme',name:'Menu Theme · Sunset',desc:'Rose and sunset interface colors.',price:'R$ 10,90',key:'SUNSET'},
    {type:'theme',name:'Menu Theme · Cyber Lime',desc:'Lime and deep green interface colors.',price:'R$ 10,90',key:'CYBER'},
    {type:'theme',name:'Menu Theme · Monochrome',desc:'Silver and graphite interface colors.',price:'R$ 7,90',key:'MONO'},
    {type:'theme',name:'Menu Theme · Ocean Blue',desc:'Ocean blue interface colors.',price:'R$ 9,90',key:'OCEAN'},
    {type:'weapon',name:'Pulse Rifle',desc:'Fictional energy rifle · 32 damage · 42-charge cell.',price:'R$ 16,90',key:'PULSE_RIFLE',gunName:'PULSE RIFLE'},
    {type:'weapon',name:'Nova Blaster',desc:'Fictional rapid energy blaster · 17 damage · 72-charge cell.',price:'R$ 18,90',key:'NOVA_BLASTER',gunName:'NOVA BLASTER'},
    {type:'weapon',name:'Ion Cannon',desc:'Fictional heavy energy cannon · 52 damage · 10-charge cell.',price:'R$ 22,90',key:'ION_CANNON',gunName:'ION CANNON'},
    {type:'weapon',name:'Arc Caster',desc:'Fictional arc-energy weapon · 39 damage · 24-charge cell.',price:'R$ 19,90',key:'ARC_CASTER',gunName:'ARC CASTER'},
    {type:'armor',name:'Energy Vest',desc:'Energy armor · 55% damage reduction.',price:'R$ 12,90',key:'ENERGY_VEST',protection:55},
    {type:'armor',name:'Titan Exo Armor',desc:'Heavy sci-fi armor · 70% damage reduction.',price:'R$ 19,90',key:'TITAN_EXO',protection:70},
    {type:'armor',name:'Phase Suit',desc:'Light phase armor · 60% damage reduction.',price:'R$ 16,90',key:'PHASE_SUIT',protection:60},
    {type:'power',name:'Aegis Field',desc:'Passive power · adds 25% damage reduction.',price:'R$ 14,90',key:'AEGIS',power:'AEGIS'},
    {type:'power',name:'Overdrive Core',desc:'Passive power · increases movement speed by 22%.',price:'R$ 14,90',key:'OVERDRIVE',power:'OVERDRIVE'},
    {type:'power',name:'Rapid Charge',desc:'Passive power · faster shots and repeat fire while holding the trigger.',price:'R$ 16,90',key:'RAPID',power:'RAPID'},
    {type:'power',name:'Medic Pulse',desc:'Press Q during a match to restore 35 health. Recharges in 30 seconds.',price:'R$ 16,90',key:'MEDIC',power:'MEDIC'},
    {type:'power',name:'Phase Shield',desc:'Press Q to block incoming damage for 5 seconds. Recharges in 25 seconds.',price:'R$ 19,90',key:'PHASE',power:'PHASE'},
    {type:'power',name:'Gravity Wave',desc:'Press Q to slow hostiles for 7 seconds. Recharges in 28 seconds.',price:'R$ 19,90',key:'GRAVITY',power:'GRAVITY'},
    {type:'power',name:'Stasis Field',desc:'Press Q to pause hostiles for 4 seconds. Recharges in 32 seconds.',price:'R$ 21,90',key:'STASIS',power:'STASIS'},
    {type:'power',name:'Repair Pulse',desc:'Press Q to restore player health and defense base. Recharges in 30 seconds.',price:'R$ 18,90',key:'REPAIR',power:'REPAIR'},
    {type:'knife',name:'Knife Skin · Carbon',desc:'Carbon knife + SHADOW SLASH: a sharp energy arc attack (Q while knife is selected).',price:'DEMO ONLY',key:'KNIFE_CARBON',skin:'CARBON'},
    {type:'knife',name:'Knife Skin · Arctic',desc:'Arctic knife + FROST SHOT: damages and slows an enemy (Q while knife is selected).',price:'DEMO ONLY',key:'KNIFE_ARCTIC',skin:'ARCTIC'},
    {type:'knife',name:'Knife Skin · Ember',desc:'Ember knife + PHOENIX FIRE: a stronger fiery attack (Q while knife is selected).',price:'DEMO ONLY',key:'KNIFE_EMBER',skin:'EMBER'},

    
    
  ];
  const groups=[
    ['THEMES','theme'],['ENERGY WEAPONS','weapon'],['ARMOR','armor'],['SPECIAL POWERS','power'],['KNIVES','knife']
  ];
  function isOwned(p){
    return storeOwned.includes(p.key)||
      (p.type==='weapon'&&owned.includes(p.gunName))||
      (p.type==='power'&&ownedPowers.includes(p.power));
  }
  function isEquipped(p){
    if(p.type==='theme')return equippedStoreTheme===p.key;
    if(p.type==='weapon')return weapon===p.gunName;
    if(p.type==='armor')return armor===p.protection;
    if(p.type==='power')return equippedPower===p.power;
    if(p.type==='knife')return equippedStoreKnife===p.skin;
    return false;
  }
  function applyProduct(p){
    if(!storeOwned.includes(p.key))storeOwned.push(p.key);
    if(p.type==='theme'){
      equippedStoreTheme=p.key;applyStoreTheme();
    }else if(p.type==='weapon'){
      if(!owned.includes(p.gunName))owned.push(p.gunName);
      weapon=p.gunName;ammo=gun().clip;reserve=gun().clip*3;
    }else if(p.type==='armor'){
      armor=p.protection;
    }else if(p.type==='power'){
      if(!ownedPowers.includes(p.power))ownedPowers.push(p.power);
      equippedPower=p.power;
    }
    if(p.type==='knife')equippedStoreKnife=p.skin;
    saveProgress();hud();
  }
  function renderStore(){
    $('shopTitle').textContent='PAID STORE · FAKE PIX TEST';$('items').innerHTML='';
    groups.forEach(([label,type])=>{
      const heading=document.createElement('h3');heading.className='store-category';
      heading.textContent=label;heading.style.gridColumn='1 / -1';$('items').append(heading);
      products.filter(p=>p.type===type).forEach(p=>{
        const card=document.createElement('article');card.className='item store-item';
        const tag=document.createElement('span');tag.className='store-tag';tag.textContent='FAKE PIX · DEMO';
        const title=document.createElement('h3');title.textContent=p.name;
        const desc=document.createElement('p');desc.textContent=p.desc;
        const price=document.createElement('div');price.className='price';price.textContent=p.price+' · FICTITIOUS TEST VALUE';
        const button=document.createElement('button');
        const has=isOwned(p),equipped=isEquipped(p);
        button.textContent=equipped?'EQUIPPED':has?'OWNED — EQUIP':'SIMULAR PIX';
        button.disabled=equipped;
        button.onclick=()=>{
          if(has){applyProduct(p);say(p.name+' EQUIPPED');renderStore();return}
          openFakePixCheckout(p);
        };
        card.append(tag,title,desc,price,button);$('items').append(card);
      });
    });
    const pixCard=document.createElement('article');pixCard.className='item store-item pix-demo';
    const pixTag=document.createElement('span');pixTag.className='store-tag';pixTag.textContent='PIX ONLY · NO CARD';
    const pixTitle=document.createElement('h3');pixTitle.textContent='FAKE PIX CHECKOUT';
    const pixDesc=document.createElement('p');pixDesc.textContent='Choose an item, simulate Pix and confirm the test to unlock a weapon, armor, power or theme.';
    const pixState=document.createElement('div');pixState.className='price';pixState.textContent='TEST MODE · NO REAL PAYMENT';
    pixCard.append(pixTag,pixTitle,pixDesc,pixState);$('items').append(pixCard);
    const note=document.createElement('p');note.className='store-notice';
    note.textContent='FAKE PIX ONLY: prices are fictional. Confirming unlocks the selected game item in this browser. No bank transfer, QR code, Pix key or real charge is created. No card details are requested.';
    $('items').append(note);show('shop');hud();
  }
  function openFakePixCheckout(p){
$('shopTitle').textContent='PURCHASE · STEP 3 OF 7';$('items').innerHTML='';
const card=document.createElement('article');card.className='item store-item pix-demo';
const title=document.createElement('h3');title.textContent='REVIEW YOUR ITEM';
const desc=document.createElement('p');desc.textContent=p.name+' — '+p.desc;
const price=document.createElement('div');price.className='price';price.textContent=p.price+' · FICTIONAL VALUE';
const next=document.createElement('button');next.className='primary';next.textContent='STEP 4 · CONFIRM ITEM';next.onclick=()=>openFakePixConfirm(p);
const cancel=document.createElement('button');cancel.textContent='CANCEL';cancel.onclick=renderStore;
card.append(title,desc,price,next,cancel);$('items').append(card);show('shop');
}
function openFakePixConfirm(p){
$('shopTitle').textContent='PURCHASE · STEP 4 OF 7';$('items').innerHTML='';
const card=document.createElement('article');card.className='item store-item pix-demo';
const title=document.createElement('h3');title.textContent='FIRST CONFIRMATION';
const text=document.createElement('p');text.textContent='Confirm item: '+p.name+' ('+p.price+'). Demo only.';
const next=document.createElement('button');next.className='primary';next.textContent='STEP 5 · VERIFY';next.onclick=()=>openFakePixVerification(p);
const cancel=document.createElement('button');cancel.textContent='CANCEL';cancel.onclick=renderStore;
card.append(title,text,next,cancel);$('items').append(card);show('shop');
}
function openFakePixVerification(p){
$('shopTitle').textContent='PURCHASE · STEP 5 OF 7';$('items').innerHTML='';
const chars='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';const codeValue=Array.from({length:6},()=>chars[Math.floor(Math.random()*chars.length)]).join('');
const card=document.createElement('article');card.className='item store-item pix-demo';
const title=document.createElement('h3');title.textContent='DEMO VERIFICATION';
const desc=document.createElement('p');desc.textContent='Type the temporary code to continue. No payment or personal details.';
const item=document.createElement('p');item.textContent=p.name+' · '+p.price;
const code=document.createElement('div');code.className='store-verification-code';code.textContent=codeValue;
const input=document.createElement('input');input.id='storeVerificationInput';input.className='store-verification-input';input.maxLength=6;input.autocomplete='off';input.placeholder='6-CHARACTER CODE';
const status=document.createElement('p');status.className='online-status';status.textContent='Waiting for code.';
const verify=document.createElement('button');verify.className='primary';verify.textContent='STEP 6 · CHECK CODE';verify.disabled=true;
input.addEventListener('input',()=>{const ok=input.value.trim().toUpperCase()===codeValue;verify.disabled=!ok;status.textContent=ok?'CODE MATCHED — CONTINUE':'Code does not match.'});
verify.onclick=()=>{if(input.value.trim().toUpperCase()===codeValue)openFakePixFinalConfirm(p)};
const back=document.createElement('button');back.textContent='BACK';back.onclick=()=>openFakePixConfirm(p);
card.append(title,desc,item,code,input,status,verify,back);$('items').append(card);show('shop');input.focus();
}
function openFakePixFinalConfirm(p){
$('shopTitle').textContent='PURCHASE · STEP 7 OF 7';$('items').innerHTML='';
const card=document.createElement('article');card.className='item store-item pix-demo';
const title=document.createElement('h3');title.textContent='FINAL CONFIRMATION';
const desc=document.createElement('p');desc.textContent='Unlock '+p.name+' as a demo item? No money is charged.';
const final=document.createElement('button');final.className='primary';final.textContent='FINAL CONFIRM · UNLOCK';final.onclick=()=>{applyProduct(p);say('DEMO ITEM UNLOCKED — NO PAYMENT MADE.');renderStore()};
const cancel=document.createElement('button');cancel.textContent='CANCEL';cancel.onclick=renderStore;
card.append(title,desc,final,cancel);$('items').append(card);show('shop');
}  renderStore();
}
$('realStore').onclick=openRealStore;
document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{mode=b.dataset.mode;document.querySelectorAll('[data-mode]').forEach(x=>x.classList.toggle('selected',x===b));const sc=$('storyControls');if(sc)sc.classList.toggle('hidden',mode!=='STORY');if(mode==='STORY')refreshStoryPanel();say('SELECTED OPERATION: '+mode)});
function waveSize(wave=level){
  if(mode==='DUEL'||mode==='5V5')return 0;
  const base={ATTACK:5,ADVANCE:5,DEFENSE:6,SURVIVAL:8,STORY:6,'BATTLE ROYALE':12}[mode]||5;
  const progression=mode==='STORY'?Math.floor((Math.min(60,wave)-1)*.42):Math.floor((Math.min(20,wave)-1)*1.45);
  return Math.min(22,base+progression);
}
function spawn(n){
  enemies=[];enemyBolts=[];
  const spots=[];
  for(let y=1;y<map.length-1;y++)for(let x=1;x<map[0].length-1;x++){
    const sx=x+.5,sy=y+.5,d=Math.hypot(sx-player.x,sy-player.y);
    if(!wall(sx,sy)&&d>2.3&&d<16&&!(mode==='DEFENSE'&&sx>16.2)&&!blocked(player.x,player.y,sx,sy))spots.push({x:sx,y:sy});
  }
  for(let i=spots.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[spots[i],spots[j]]=[spots[j],spots[i]]}
  const chosen=[];
  for(const gap of [1.2,.65,0]){
    for(const p of spots){
      if(chosen.length>=n)break;
      if(!chosen.some(q=>Math.hypot(q.x-p.x,q.y-p.y)<gap+.01))chosen.push(p);
    }
    if(chosen.length>=n)break;
  }
  chosen.forEach((p,i)=>{
    const pegasus=level===(mode==='STORY'?60:20)&&i===0;
    const boss=pegasus||(level>1&&(mode==='STORY'?level%6===0:level%3===0)&&i===0);
    const difficultyScale=mode==='STORY'?(storyDifficulty==='EASY'?.78:storyDifficulty==='HARD'?1.35:1):1;
    const hpValue=Math.round((pegasus?1800:boss?260+level*38:55+level*12)*difficultyScale);
    enemies.push({x:p.x,y:p.y,hp:hpValue,max:hpValue,boss,pegasus,speed:pegasus?.38:boss?.48:Math.min(1.25,.65+level*.025),hit:0,nextShot:performance.now()+900+Math.random()*1100});
  });
}
function beginNextWave(){
  if(waveBreakUntil||!playing||adPlaying)return;
  if(mode!=='DUEL'&&mode!=='5V5'&&level>=(mode==='STORY'?60:20)){if(mode==='STORY')saveStoryProgress(61);finishGameOver(mode==='STORY'?'PEGASUS DEFEATED — OPERATION IRON DAWN COMPLETE!':'PEGASUS DEFEATED — CAMPAIGN COMPLETE!');say(mode==='STORY'?'OPERATION IRON DAWN COMPLETE — ALL 60 MISSIONS CLEARED!':'CAMPAIGN COMPLETE — ALL 20 WAVES CLEARED!');return}
  say(mode==='STORY'?'MISSION '+level+' COMPLETE — '+(level<60?storyBriefing(level+1):'FINAL OBJECTIVE COMPLETE'):mode==='DUEL'?'ROUND '+level+' WON — NEXT OPPONENT INCOMING':'WAVE '+level+' CLEARED');
  if(mode!=='DUEL'&&mode!=='5V5'&&level%5===0){showWaveAd();hud();return;}
  waveBreakUntil=performance.now()+4500;hud();
}
function ensureWaveAdMarkup(){const overlay=$('waveAd');if(!overlay)return null;overlay.innerHTML='<div class="wave-ad-card"><p class="eyebrow">IRON FRONT / SPONSOR</p><div class="ad-brand-mark" aria-hidden="true">IF</div><h2>ADVERTISEMENT</h2><div class="ad-visual" role="img" aria-label="IRON FRONT sponsor scene"><div class="ad-road"></div><div class="ad-vehicle"><span class="ad-window"></span><span class="ad-window"></span><span class="ad-window"></span><span class="ad-wheel"></span><span class="ad-wheel ad-wheel-right"></span></div><div class="ad-light"></div></div><h3 class="ad-message">THANK YOU FOR SUPPORTING IRON FRONT</h3><p class="ad-submessage">Your support helps keep the game running.</p><p id="waveAdCountdown" class="wave-ad-countdown">AD ENDS IN 30 SECONDS</p></div>';return overlay;}
function showWaveAd(){if(adPlaying)return;const overlay=ensureWaveAdMarkup();if(!overlay){waveBreakUntil=performance.now()+30000;return;}adPlaying=true;waveBreakUntil=0;if(waveAdTimer){clearTimeout(waveAdTimer);waveAdTimer=null}if(waveAdCountdownTimer){clearInterval(waveAdCountdownTimer);waveAdCountdownTimer=null}const countdown=$('waveAdCountdown');overlay.classList.remove('hidden');let remaining=30;const deadline=Date.now()+30000;if(countdown)countdown.textContent='AD ENDS IN 30 SECONDS';waveAdCountdownTimer=setInterval(()=>{if(!adPlaying)return;const next=Math.max(0,Math.ceil((deadline-Date.now())/1000));if(next!==remaining){remaining=next;if(countdown)countdown.textContent=remaining===0?'AD ENDING…':'AD ENDS IN '+remaining+' SECOND'+(remaining===1?'':'S')}if(remaining===0){clearInterval(waveAdCountdownTimer);waveAdCountdownTimer=null}},250);waveAdTimer=setTimeout(endWaveAd,30000);}
function endWaveAd(){if(!adPlaying)return;adPlaying=false;if(waveAdTimer){clearTimeout(waveAdTimer);waveAdTimer=null;}if(waveAdCountdownTimer){clearInterval(waveAdCountdownTimer);waveAdCountdownTimer=null;}const overlay=$('waveAd');if(overlay)overlay.classList.add('hidden');waveBreakUntil=performance.now();advanceWave(performance.now());last=performance.now();if(playing&&!paused)requestAnimationFrame(loop);}
function advanceWave(now){
  if(!waveBreakUntil||now<waveBreakUntil)return;
  waveBreakUntil=0;
  level++;
  if(mode==='STORY')saveStoryProgress(level);
  const count=waveSize(level);
  spawn(count);
  // A small reserve refill rewards completing a wave without filling the magazine automatically.
  reserve+=Math.max(4,Math.ceil(gun().clip*.35));
  say(mode==='DUEL'?'ROUND '+level+' — ONE OPPONENT':'WAVE '+level+' — '+count+' HOSTILES INCOMING');
  hud();
}
function start(){activeStoryVehicle=null;storyVehicleHintAt=0;if(mode==='5V5'){onlineMode='5V5';show('online');onlineStatus('CREATE OR JOIN A ROOM — 10 REAL PLAYERS REQUIRED');return}level=mode==='STORY'&&storyResumeLevel>1?storyResumeLevel:1;storyResumeLevel=1;waveBreakUntil=0;reloadUntil=0;hp=100;baseHp=100;configureMap();
  // Start the campaign inside the central combat area, facing the visible structures.
  // The generic attack spawn faced down the empty east-west avenue, making Story look blank.
  const storyStartTarget=mode==='STORY'?storyWaypointForMission(level):null;
  player={...(mode==='STORY'?{x:49.5,y:49.5,a:storyStartTarget?Math.atan2(storyStartTarget.z-49.5,storyStartTarget.x-49.5):-Math.PI/2}:(spawnPoints[mode]||spawnPoints.ATTACK))};
  ammo=gun().clip;reserve=gun().clip*3;bus=mode==='BATTLE ROYALE';if(bus){show('bus');return}spawn(waveSize(level));launch()}
const storyMissions=[
['FRONTIER LANDING','Secure the landing zone','Your squad reaches the frontier. Clear the hostile patrols and find the missing team.'],
['RADIO SILENCE','Recover the signal log','An outpost has gone quiet. Locate the radio records and reopen communications.'],
['DUST ROAD','Protect the supply route','A supply convoy is waiting beyond the ridge. Clear the road so it can move.'],
['OUTPOST ZERO','Take the watchtower','The enemy has fortified the watchtower. Break through and secure the position.'],
['THE FIRST WALL','Defeat the chapter commander','A field commander is blocking the advance. Push through the defenses and win the first major encounter.'],
['COLD TRAIL','Find the missing squad','Follow the trail through the frozen outskirts and bring the lost squad back.'],
['WHITEOUT','Reach the relay station','Visibility is low. Fight through the snowfield and restore the relay.'],
['FROZEN GATE','Hold the northern pass','Enemy reinforcements are approaching the pass. Hold the position.'],
['DEEP COVER','Secure the forest road','Move through the forest and clear the route to the extraction zone.'],
['NIGHT WATCH','Stop the night assault','The enemy is attacking under cover of darkness. Defend the safe route.'],
['BROKEN LINE','Retake the industrial block','The industrial district has fallen. Retake the block and secure the factory entrance.'],
['HOT ZONE','Disable the command post','Push into the hot zone and silence the enemy command post.'],
['HIDDEN HARBOR','Protect the evacuation','Survivors are waiting at the harbor. Keep the evacuation route open.'],
['LAST CARGO','Escort the supply team','The supply team is pinned down. Clear the area so they can leave safely.'],
['IRON BRIDGE','Defeat the bridge commander','A heavily protected commander is holding the bridge. Break the blockade.'],
['DEAD SIGNAL','Restore the communications hub','The communications hub is offline. Fight through and bring it back online.'],
['RED SECTOR','Secure the city square','Enemy units control the square. Clear the area for allied forces.'],
['FINAL APPROACH','Reach the enemy perimeter','The final enemy position is ahead. Push through the perimeter defenses.'],
['SIEGE BREAKER','Defeat the elite guard','An elite guard unit is protecting the final stronghold. Overcome the defense.'],
['HARBOR SIGNAL','Restore the harbor network','Recover the navigation files and identify the command signal before the next operation.'],
["ASHES AT DAWN","Secure the ruined district","Search the damaged streets and reopen the route for the rescue team."],
["BROKEN CONVOY","Recover the field supplies","Locate scattered supply cases and hold the area until the convoy can move."],
["SIGNAL HUNT","Find the hidden transmitter","Trace the intermittent signal through the abandoned service buildings."],
["RIVER CROSSING","Secure the crossing point","Clear the approach and keep the crossing route open for allied units."],
["SILENT DEPOT","Inspect the empty depot","Investigate the depot and identify the source of the missing equipment."],
["NORTH WATCH","Reclaim the observation post","Reach the ridge post and secure the area before the next patrol arrives."],
["FROSTLINE","Restore the weather station","Push through the snowbound station grounds and bring its systems back online."],
["ECHOES IN ICE","Recover the squad recorder","Search the frozen outpost for the recorder and uncover the squad's last report."],
["WHITE HORIZON","Hold the ridge","Defend the ridge position while the support team withdraws."],
["GLACIER PASS","Break the blockade","Open the mountain pass and defeat the unit guarding the road."],
["UNDERGROUND ROUTE","Map the service tunnels","Explore the underground access route and secure its exits."],
["DARK FACTORY","Restore the power grid","Reach the control room and bring the industrial district's power back online."],
["FURNACE DISTRICT","Secure the loading yard","Clear the loading yard so allied transports can enter the factory zone."],
["STEEL SHADOW","Locate the missing engineer","Search the workshop complex and recover the engineer's data drive."],
["NIGHT SHIFT","Protect the evacuation team","Keep the evacuation corridor clear until the team reaches safety."],
["HARBOR LIGHTS","Reactivate the harbor beacon","Reach the beacon station and restore its navigation signal."],
["TIDAL LOCK","Secure the floodgate","Take control of the floodgate controls and protect the service platform."],
["CONTAINER MAZE","Find the command case","Search the container yard and recover the encrypted command case."],
["LAST FERRY","Hold the pier","Protect the pier while the final transport prepares to depart."],
["HARBOR MASTER","Defeat the harbor commander","Overcome the commander guarding the harbor control building."],
["CITY OF GLASS","Enter the old quarter","Move through the damaged city blocks and secure the first intersection."],
["MARKET DISTRICT","Reopen the civilian route","Clear the market district and reopen the marked safe corridor."],
["SUBSTATION","Restore communications power","Secure the substation so the communications network can restart."],
["ROOFTOP SIGNAL","Reach the relay roof","Find the rooftop relay and restore the long-range signal."],
["UNDERPASS","Secure the transit tunnel","Clear the tunnel entrances and secure the route through the city."],
["CIVIC CENTER","Retake the central square","Secure the square and establish a safe staging area."],
["CLOCKTOWER","Recover the city map","Reach the clocktower archive and recover the missing operations map."],
["NARROW STREETS","Break the street blockade","Open the narrow streets so allied support can advance."],
["FINAL DISTRICT","Secure the outer district","Push through the outer district and locate the stronghold entrance."],
["CITY COMMANDER","Defeat the district commander","Face the commander holding the city command post."],
["OUTER PERIMETER","Survey the final defenses","Approach the perimeter and identify the safest route forward."],
["SIGNAL BLACKOUT","Restore the uplink","Reach the uplink station and bring the network back online."],
["WATCHER'S RIDGE","Secure the overlook","Take the overlook and mark the final stronghold's access points."],
["SUPPLY CUT","Protect the last supply run","Keep the supply route open while the final equipment is delivered."],
["BREACH POINT","Secure the entry zone","Clear the entry zone and prepare the allied advance."],
["INNER WALL","Break the inner blockade","Overcome the stronghold's outer guard and reach the inner wall."],
["COMMAND ARCHIVE","Recover the operation files","Find the archive and uncover Pegasus's final plan."],
["POWER CORE","Disable the defense grid","Reach the power facility and shut down the stronghold's defense network."],
["ELITE QUARTERS","Defeat the elite guard","Overcome the stronghold's elite unit and open the command route."],
["IRON GATE","Secure the final approach","Hold the approach while allied forces prepare to enter."],
["PEGASUS RISING","Confront Pegasus","Enter the command zone, defeat Pegasus, and bring Operation Iron Dawn to an end."]
];
const storyChapters=[
["CHAPTER I","THE FRONTIER","A missing squad and a silent outpost reveal the first trace of a coordinated invasion."],
["CHAPTER II","FROZEN FRONT","Across the northern pass, restore the relay and uncover who is directing the attacks."],
["CHAPTER III","SHADOW INDUSTRIES","The trail leads into the industrial zone. Break the blockade and protect the evacuation."],
["CHAPTER IV","THE HARBOR","Recover the missing cargo and secure the evacuation route through the harbor."],
["CHAPTER V","CITY OF ASH","Retake the city districts and reconnect the communications network."],
["CHAPTER VI","THE LAST LINE","Allied forces regroup for a final push through the outer defenses."],
["CHAPTER VII","BLACKOUT PROTOCOL","Restore the uplink and uncover the stronghold's hidden defense system."],
["CHAPTER VIII","THE STRONGHOLD","Break through the inner perimeter and recover the command archive."],
["CHAPTER IX","IRON SIEGE","Disable the defense grid and defeat the elite guard protecting Pegasus."],
["CHAPTER X","IRON DAWN","Enter the command zone and end the operation in the final confrontation."]
];
function storyChapter(n){return storyChapters[Math.min(9,Math.floor((n-1)/6))]}
const storyMissionWaypoints=[[55.5,55.5],[43.5,55.5],[31.5,43.5],[67.5,43.5],[79.5,55.5],[91.5,67.5],[19.5,79.5],[7.5,91.5],[19.5,31.5],[31.5,19.5],[55.5,19.5],[79.5,31.5],[91.5,43.5],[67.5,79.5],[43.5,91.5],[7.5,31.5],[19.5,55.5],[31.5,67.5],[55.5,79.5],[79.5,91.5]];
function storyWaypointForMission(n){const p=storyMissionWaypoints[(Math.max(1,Math.min(60,Number(n)||1))-1)%storyMissionWaypoints.length];return {x:p[0],z:p[1]};}
function storyBriefing(n){const m=storyMissions[Math.max(0,Math.min(59,n-1))],ch=storyChapter(n);return ch[0]+' / '+ch[1]+' — MISSION '+String(n).padStart(2,'0')+'/60: '+m[0]+'. OBJECTIVE: '+m[1]+'. '+m[2]+' DIFFICULTY: '+storyDifficulty+'.'}
function refreshStoryPanel(){const p=$('storyProgress'),b=$('storyContinue'),d=$('storyDifficulty'),title=$('storyMissionTitle'),chapter=$('storyChapterTitle'),desc=$('storyMissionBrief'),bar=$('storyProgressBar'),count=$('storyMissionCount');let saved=1;try{saved=Number(localStorage.getItem('ironfront-story-progress')||1)}catch(e){}saved=Number.isFinite(saved)?Math.max(1,Math.min(61,saved)):1;const next=saved>60?1:saved,m=storyMissions[next-1],ch=storyChapter(next),done=Math.min(60,saved-1);if(p)p.textContent=done+' / 60 MISSIONS COMPLETED'+(saved>60?' · CAMPAIGN COMPLETE':'');if(b){b.disabled=false;b.textContent=saved>60?'REPLAY CAMPAIGN FROM MISSION 01 →':saved===1?'START CAMPAIGN · MISSION 01 →':'CONTINUE · MISSION '+String(saved).padStart(2,'0')+' →';}if(d)d.value=storyDifficulty;if(title)title.textContent=m[0];if(chapter)chapter.textContent=ch[0]+' · '+ch[1];if(desc)desc.textContent=m[1]+' — '+m[2];if(bar)bar.style.width=(done/60*100)+'%';if(count)count.textContent='MISSION '+String(next).padStart(2,'0')+' / 60';}
function saveStoryProgress(next){if(mode!=='STORY')return;try{localStorage.setItem('ironfront-story-progress',String(next))}catch(e){}refreshStoryPanel();}
$('storyDifficulty')?.addEventListener('change',e=>{storyDifficulty=e.target.value;try{localStorage.setItem('ironfront-story-difficulty',storyDifficulty)}catch(err){}refreshStoryPanel();});
$('storyContinue')?.addEventListener('click',()=>{let saved=1;try{saved=Number(localStorage.getItem('ironfront-story-progress')||1)}catch(e){}storyResumeLevel=Number.isFinite(saved)&&saved>1&&saved<=60?saved:1;start();});
refreshStoryPanel();
function launch(){bus=false;playing=true;paused=false;show('game');$('modeLabel').textContent=(mode==='DUEL'?'1V1 DUEL':mode==='5V5'?'5V5 ONLINE':mode==='STORY'?'STORY MODE':mode)+' / '+currentTheme.label;last=performance.now();hud();say(mode==='STORY'?storyBriefing(level)+' · F TO ENTER / EXIT CITY VEHICLES':mode==='DUEL'?'1V1 DUEL — DEFEAT THE OPPONENT':mode==='5V5'?'5V5 ONLINE — BLUE VS RED':'MISSION LIVE — ELIMINATE HOSTILES');requestAnimationFrame(loop)}
function createBattleLoot(){
  const spots=[];
  for(let y=1;y<map.length-1;y++)for(let x=1;x<map[y].length-1;x++){
    const px=x+.5,py=y+.5;
    if(!wall(px,py)&&Math.hypot(px-player.x,py-player.y)>2.2)spots.push({x:px,y:py});
  }
  for(let i=spots.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[spots[i],spots[j]]=[spots[j],spots[i]]}
  const types=['weapon','armor','med','ammo','ammo','med','weapon','armor','ammo','med','ammo','weapon','armor','med'];
  brLoot=spots.slice(0,types.length).map((p,i)=>({...p,type:types[i]}));
}
$('play').onclick=()=>{if(mode==='DUEL'){show('online');onlineStatus('CREATE A ROOM OR JOIN WITH A CODE')}else start()};
$('jump').onclick=()=>{
  level=1;waveBreakUntil=0;
  brZoneCenter={x:12,y:12};brZoneRadius=10.8;
  player={...(spawnPoints['BATTLE ROYALE'])};
  spawn(waveSize(1));createBattleLoot();
  brStartedAt=performance.now();brDropUntil=brStartedAt+5200;brLastZoneTick=brStartedAt;
  launch();say('PARACHUTE DROP — LANDING IN 5 SECONDS. LOOT IS SCATTERED AROUND THE TOWN.');
};
$('fullscreen').onclick=toggleFullscreen;
function toggleFullscreen(){const target=$('game');if(!document.fullscreenElement){target.requestFullscreen?.().then(()=>{$('fullscreen').textContent='EXIT FULL SCREEN ⛶'}).catch(()=>say('FULL SCREEN NOT AVAILABLE — PRESS F11'));}else{document.exitFullscreen?.().then(()=>{$('fullscreen').textContent='FULL SCREEN ⛶'});}}
document.addEventListener('fullscreenchange',()=>{$('fullscreen').textContent=document.fullscreenElement?'EXIT FULL SCREEN ⛶':'FULL SCREEN ⛶';});
$('quit').onclick=()=>{playing=false;if(mode==='DUEL'||mode==='5V5'){sendNet({type:'leave'});closeOnline()}show('menu');say('MISSION ENDED')};
$('retryGame').onclick=()=>{if(mode==='5V5'){closeOnline();onlineMode='5V5';show('online');onlineStatus('CREATE A NEW 5V5 ROOM TO PLAY AGAIN.');return}if(mode==='DUEL'){if(!onlineReady||!peerConn||!peerConn.open){onlineStatus('CONNECTION LOST — CREATE A NEW ROOM TO PLAY AGAIN.');closeOnline();show('online');return}sendNet({type:'rematch'});startOnlineRematch()}else start()};$('gameOverMenu').onclick=()=>{playing=false;paused=false;if(mode==='DUEL'||mode==='5V5'){sendNet({type:'leave'});closeOnline()}show('menu');say('MISSION ENDED — SELECT A NEW OPERATION')};
$('pause').onclick=()=>{paused=!paused;$('pause').textContent=paused?'RESUME':'PAUSE';if(!paused){last=performance.now();requestAnimationFrame(loop)}};
function reload(){
  const now=performance.now();
  if(!playing||reloadUntil>now||ammo>=gun().clip)return;
  reloadUntil=now+5000;
  say('RELOADING — 5 SECONDS');
}
function finishReload(now){
  if(reloadUntil&&now>=reloadUntil){
    ammo=gun().clip;reloadUntil=0;hud();say('RELOAD COMPLETE — AMMO READY');
  }
}
$('reload').onclick=reload;
if($('usePower'))$('usePower').onclick=activateEquippedPower;

window.addEventListener('keydown',e=>{const key=typeof e.key==='string'?e.key.toLowerCase():'';if(!key)return;keys[key]=true;if(key==='q'&&!e.repeat)activateEquippedPower();if(key==='r')reload();if(key==='1'&&!e.repeat){knifeSelected=true;mouseHeld=false;say('KNIFE SELECTED')}if(key==='2'&&!e.repeat){knifeSelected=false;mouseHeld=false;say('FIREARM SELECTED')}if(key==='e')useKnifeTool();if(key==='f'&&!e.repeat)toggleStoryVehicle();if(key==='c'&&!e.repeat)startStoryRace();if(key==='escape'&&playing)$('pause').click()});window.addEventListener('keyup',e=>{const key=typeof e.key==='string'?e.key.toLowerCase():'';if(key)keys[key]=false});
let lastMouseX=null;canvas.addEventListener('pointermove',e=>{let r=canvas.getBoundingClientRect(),x=(e.clientX-r.left)*LOGICAL_WIDTH/r.width;if(lastMouseX!==null)player.a+=(x-lastMouseX)/LOGICAL_WIDTH*2.1;lastMouseX=x});canvas.addEventListener('pointerleave',()=>lastMouseX=null);
canvas.addEventListener('pointerdown',e=>{const rect=canvas.getBoundingClientRect(),sx=LOGICAL_WIDTH/rect.width,sy=LOGICAL_HEIGHT/rect.height,cx=(e.clientX-rect.left)*sx,cy=(e.clientY-rect.top)*sy;if(mode==='BATTLE ROYALE'&&cx>=24&&cx<=78&&cy>=438&&cy<=496){e.preventDefault();knifeSelected=!knifeSelected;mouseHeld=false;say(knifeSelected?'KNIFE SELECTED':'FIREARM SELECTED');return}if(e.button===0||e.button===2){e.preventDefault();canvas.setPointerCapture(e.pointerId);mouseHeld=true;fire()}});
window.addEventListener('pointerup',()=>mouseHeld=false);
window.addEventListener('pointercancel',()=>mouseHeld=false);
const touchKeyPointers=new Map();
window.addEventListener('blur',()=>{mouseHeld=false;touchKeyPointers.clear();keys.w=keys.a=keys.s=keys.d=false;});
document.querySelectorAll('[data-touch-key]').forEach(button=>{
  const key=button.dataset.touchKey;
  const release=e=>{if(touchKeyPointers.get(e.pointerId)===key){touchKeyPointers.delete(e.pointerId);keys[key]=[...touchKeyPointers.values()].includes(key);button.classList.remove('is-held')}};
  button.addEventListener('pointerdown',e=>{e.preventDefault();touchKeyPointers.set(e.pointerId,key);keys[key]=true;button.classList.add('is-held');button.setPointerCapture(e.pointerId)});
  button.addEventListener('pointerup',release);
  button.addEventListener('pointercancel',release);
  button.addEventListener('lostpointercapture',release);
});
document.querySelectorAll('[data-touch-action]').forEach(button=>{
  const action=button.dataset.touchAction;
  const release=()=>{if(action==='fire')mouseHeld=false;button.classList.remove('is-held')};
  button.addEventListener('pointerdown',e=>{
    e.preventDefault();button.classList.add('is-held');button.setPointerCapture(e.pointerId);
    if(action==='fire'){mouseHeld=true;fire()}
    else if(action==='reload')reload();
    else if(action==='knife'){knifeSelected=!knifeSelected;mouseHeld=false;say(knifeSelected?'KNIFE SELECTED':'FIREARM SELECTED')}
  });
  button.addEventListener('pointerup',release);
  button.addEventListener('pointercancel',release);
  button.addEventListener('lostpointercapture',release);
});
window.addEventListener('pointercancel',()=>{mouseHeld=false;});
window.addEventListener('blur',()=>mouseHeld=false);
canvas.addEventListener('contextmenu',e=>e.preventDefault());
function angleDiff(a,b){return Math.atan2(Math.sin(a-b),Math.cos(a-b))}
function fire(){
  const now=performance.now();
  if(!playing||paused)return;
  if(knifeSelected){
    if(now-knifeLastHit<550)return;
    knifeLastHit=now;
    let target=null,best=1.55;
    enemies.forEach(e=>{const d=Math.hypot(e.x-player.x,e.y-player.y);if(d<best&&!blocked(player.x,player.y,e.x,e.y)){best=d;target=e}});
    if(mode==='DUEL'&&onlineReady&&remotePlayer){
      const d=Math.hypot(remotePlayer.x-player.x,remotePlayer.y-player.y);
      if(d<best&&!blocked(player.x,player.y,remotePlayer.x,remotePlayer.y)){sendNet({type:'hit',damage:40});target={x:remotePlayer.x,y:remotePlayer.y};best=d}
    }else if(mode==='5V5'&&onlineReady){
      let opponent=null;Object.values(teamPlayers).forEach(p=>{if(p.id===myPlayerId||p.hp<=0||p.team===myTeam)return;const d=Math.hypot(p.x-player.x,p.y-player.y);if(d<best&&!blocked(player.x,player.y,p.x,p.y)){best=d;opponent=p}});
      if(opponent){if(onlineRole==='host')teamDamage(myPlayerId,opponent.id,40);else sendNet({type:'hit',target:opponent.id,damage:40});target={x:opponent.x,y:opponent.y}}
    }
    if(target){
      if(target!==remotePlayer&&!(mode==='5V5'&&target.id))target.hp-=40;
      shotFx={until:now+160,target:{x:target.x,y:target.y}};say('KNIFE HIT — 40 DAMAGE');
      if(target!==remotePlayer&&!(mode==='5V5'&&target.id)&&target.hp<=0){coins+=target.boss?500:100;enemies=enemies.filter(e=>e!==target);say(target.boss?'BOSS DEFEATED +500 CREDITS':'ENEMY DEFEATED +100 CREDITS');if(!enemies.length){hp=Math.min(100,hp+15);beginNextWave()}}
    }else say('TOO FAR — MOVE CLOSER');
    hud();return;
  }
  if(reloadUntil>now||now-lastShot<gun().rate*(equippedPower==='RAPID'?.62:1))return;
  let target=null,best=Infinity;
  // Manual shot only: the crosshair direction must intersect the enemy's small on-screen hit area.
  enemies.forEach(e=>{
    const d=Math.hypot(e.x-player.x,e.y-player.y),a=Math.atan2(e.y-player.y,e.x-player.x),diff=Math.abs(angleDiff(a,player.a));
    const hitAngle=mode==='BATTLE ROYALE'?.24:Math.atan2(.07,d);
    if(d<(mode==='BATTLE ROYALE'?18:14)&&diff<=hitAngle&&diff<best&&!blocked(player.x,player.y,e.x,e.y)){best=diff;target=e}
  });
  if(ammo<=0){
    if(now-emptyMessageAt>1200){say('MAGAZINE EMPTY — PRESS R TO RELOAD');emptyMessageAt=now}
    return;
  }
  lastShot=now;ammo--;muzzleFlashUntil=now+95;cameraKick=Math.min(.28,cameraKick+.16);
  shotFx={until:now+115,target:target?{x:target.x,y:target.y}:null};
  if(mode==='DUEL'&&onlineReady&&remotePlayer){
    const d=Math.hypot(remotePlayer.x-player.x,remotePlayer.y-player.y),a=Math.atan2(remotePlayer.y-player.y,remotePlayer.x-player.x),diff=Math.abs(angleDiff(a,player.a));
    if(d<14&&diff<=Math.atan2(.20,d)&&!blocked(player.x,player.y,remotePlayer.x,remotePlayer.y)){sendNet({type:'hit',damage:gun().damage});say('HIT — '+gun().damage+' DAMAGE');}
    else say('SHOT FIRED — NO TARGET HIT');
  }else if(mode==='5V5'&&onlineReady){
    let hit=null,best=Infinity;
    Object.values(teamPlayers).forEach(p=>{
      if(p.id===myPlayerId||p.team===myTeam||p.hp<=0)return;
      const d=Math.hypot(p.x-player.x,p.y-player.y),a=Math.atan2(p.y-player.y,p.x-player.x),diff=Math.abs(angleDiff(a,player.a));
      if(d<14&&diff<=Math.atan2(.20,d)&&diff<best&&!blocked(player.x,player.y,p.x,p.y)){best=diff;hit=p}
    });
    if(hit){if(onlineRole==='host')teamDamage(myPlayerId,hit.id,gun().damage);else sendNet({type:'hit',target:hit.id,damage:gun().damage});say('HIT — ENEMY TEAM')}else say('SHOT FIRED — NO ENEMY HIT');
  }else if(target){
    target.hp-=gun().damage;say('HIT — '+gun().damage+' DAMAGE');
    if(target.hp<=0){
      coins+=target.boss?500:100;enemies=enemies.filter(e=>e!==target);
      say(target.boss?'BOSS DEFEATED +500 CREDITS':'ENEMY DEFEATED +100 CREDITS');
      if(!enemies.length){hp=Math.min(100,hp+15);beginNextWave()}
    }
  }else{say('SHOT FIRED — NO TARGET HIT')}
  hud();
}
function rayInfo(a){
  const ca=Math.cos(a),sa=Math.sin(a);let d=0,px=player.x,py=player.y;
  while(d<24){
    d+=.025;const x=player.x+ca*d,y=player.y+sa*d;
    if(wall(x,y)){
      const side=Math.floor(x)!==Math.floor(px)?0:1;
      const material=(map[Math.floor(y)]||'')[Math.floor(x)]||'1';
      const u=side===0?y-Math.floor(y):x-Math.floor(x);
      return {d:Math.max(.01,d*Math.cos(a-player.a)),raw:d,x,y,side,u,material};
    }
    px=x;py=y;
  }
  return {d:24,raw:24,x:player.x+ca*24,y:player.y+sa*24,side:0,u:0,material:'0'};
}
function cast(a){return rayInfo(a).d}

/* 3D FIELD RENDERER — replaces the 2.5D picture while keeping the existing game controls. */
let storyVehicles=[],storyTraffic=[],storyPedestrians=[],activeStoryVehicle=null,storyVehicleHintAt=0;
let threeRenderer=null,threeScene=null,threeCamera=null,threeRoot=null,threeWrapper=null;
let threeHudCanvas=null,threeHudCtx=null,threeWorldMode='',threeInitAttempted=false,threeInitRetryAt=0,threeInitError='',threeLoadPending=false;
let threeEnemyModels=new Map(),threePlayerModels=new Map(),threeBoltModels=new Map();
let threeMaterials=null,threeViewModel=null,threeSun=null,threeHemiLight=null,threeStoryAvatar=null;
let storyDayClock=0;
let threeCameraTarget=null,threeCameraReady=false;
let threeClouds=[];
let threeStreetLights=[];
let threeMissionMarker=null;
let storyRainLines=null,storyRainGeometry=null,storyRainCount=260,storyRainLastX=0,storyRainLastZ=0;
let storyWeather='CLEAR',storyWeatherLabel='CLEAR',storyCurrentDaylight=1;
let storyPickups=[],storyRaceCheckpoints=[],storyRaceActive=false,storyRaceIndex=0,storyRaceStartedAt=0,storyBestRace=0,storyCollectedIds=[];
try{storyCollectedIds=JSON.parse(localStorage.getItem('ironfront-story-collectibles-v1')||'[]');if(!Array.isArray(storyCollectedIds))storyCollectedIds=[];}catch(e){storyCollectedIds=[];}
try{storyBestRace=Number(localStorage.getItem('ironfront-story-best-race')||0)||0;}catch(e){storyBestRace=0;}

function initThreeRenderer(){
  const now=performance.now();
  // The 3D world belongs only to Story. Other modes retain their original renderer.
  if(mode!=='STORY'){
    if(threeRenderer)disableThreeRenderer();
    threeInitAttempted=false;threeInitRetryAt=0;threeInitError='';
    return false;
  }
  if(threeRenderer)return true;
  if(threeInitAttempted&&now<threeInitRetryAt)return false;

  // If the bundled script was unavailable during the first page load, fetch it
  // again instead of permanently locking Story into the old 2D arena.
  if(!window.THREE||typeof window.THREE.WebGLRenderer!=='function'){
    threeInitError='LOADING LOCAL THREE.JS';
    if(!threeLoadPending&&now>=threeInitRetryAt){
      threeLoadPending=true;
      const loader=document.createElement('script');
      loader.src='vendor/three.min.js?v=160-local-retry';
      loader.async=true;
      loader.onload=()=>{
        threeLoadPending=false;
        if(window.THREE&&typeof window.THREE.WebGLRenderer==='function'){
          threeInitError='';threeInitAttempted=false;threeInitRetryAt=0;
        }else{
          threeInitError='THE LOCAL 3D ENGINE FILE LOADED WITHOUT WEBGLRENDERER';
          threeInitRetryAt=performance.now()+8000;
        }
      };
      loader.onerror=()=>{
        threeLoadPending=false;
        threeInitError='COULD NOT LOAD vendor/three.min.js';
        threeInitRetryAt=performance.now()+8000;
      };
      (document.head||document.documentElement).appendChild(loader);
    }
    return false;
  }
  if(!canvas||!canvas.parentNode){
    threeInitError='THE GAME VIEW IS NOT READY';
    threeInitRetryAt=now+1500;
    return false;
  }

  threeInitAttempted=true;
  try{
    const T=window.THREE;
    const parent=canvas.parentNode;
    threeWrapper=document.createElement('div');
    threeWrapper.id='story3dViewport';
    threeWrapper.className='three-viewport';
    threeWrapper.style.cssText='position:relative;width:100%;height:auto;aspect-ratio:900/520;overflow:hidden;background:#263238;touch-action:none;';
    parent.insertBefore(threeWrapper,canvas);
    // Detect a desktop-class pointer instead of treating every touchscreen PC
    // as a mobile device. Gaming laptops with touchscreens can still use the PC profile.
    const desktopPointer=!!(window.matchMedia&&window.matchMedia('(pointer:fine)').matches&&window.matchMedia('(hover:hover)').matches);
    const gamingPC=desktopPointer;
    threeRenderer=new T.WebGLRenderer({antialias:gamingPC,alpha:false,powerPreference:gamingPC?'high-performance':'low-power',precision:gamingPC?'highp':'mediump'});
    threeRenderer.setPixelRatio(Math.min(window.devicePixelRatio||1,gamingPC?2.5:1));
    threeRenderer.setSize(Math.max(320,canvas.clientWidth||900),Math.max(180,canvas.clientHeight||520),false);
    threeRenderer.shadowMap.enabled=true;
    threeRenderer.shadowMap.type=T.PCFSoftShadowMap;
    threeRenderer.outputColorSpace=T.SRGBColorSpace;
    threeRenderer.toneMapping=T.ACESFilmicToneMapping;
    threeRenderer.toneMappingExposure=1.12;
    threeWrapper.appendChild(threeRenderer.domElement);
    threeRenderer.domElement.classList.add('three-webgl');
    threeRenderer.domElement.style.cssText='display:block;width:100%;height:100%;';
    threeHudCanvas=document.createElement('canvas');
    threeHudCanvas.width=LOGICAL_WIDTH;
    threeHudCanvas.height=LOGICAL_HEIGHT;
    threeHudCanvas.className='three-hud';
    threeHudCtx=threeHudCanvas.getContext('2d');
    threeWrapper.appendChild(threeHudCanvas);
    canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;z-index:0;pointer-events:auto;';
    canvas.classList.add('three-input-surface');
    threeWrapper.appendChild(canvas);
    threeScene=new T.Scene();
    threeCamera=new T.PerspectiveCamera(69,900/520,.08,520);
    threeCameraTarget=new T.Vector3();threeCameraReady=false;
    threeHemiLight=new T.HemisphereLight('#e5eee9','#343b32',1.35);threeScene.add(threeHemiLight);
    threeScene.add(new T.AmbientLight('#b8c4c2',.32));
    threeSun=new T.DirectionalLight('#fff0d2',2.8);
    threeSun.position.set(-24,38,22);
    threeSun.castShadow=true;
    threeSun.shadow.mapSize.set(gamingPC?2048:512,gamingPC?2048:512);
    threeSun.shadow.camera.left=-26;threeSun.shadow.camera.right=26;
    threeSun.shadow.camera.top=26;threeSun.shadow.camera.bottom=-26;
    threeSun.shadow.camera.near=1;threeSun.shadow.camera.far=100;
    threeSun.shadow.bias=-.00018;
    threeSun.shadow.normalBias=.035;
    threeSun.target.position.set(50,0,50);
    threeScene.add(threeSun);threeScene.add(threeSun.target);
    threeMaterials=createThreeMaterials();
    createThreeViewModel();
    resizeThreeRenderer();
    window.addEventListener('resize',resizeThreeRenderer,{passive:true});
    threeInitError='';
    return true;
  }catch(error){
    threeInitError=String(error&&error.message||error||'UNKNOWN WEBGL ERROR').slice(0,180);
    disableThreeRenderer(error);
    threeInitAttempted=false;
    threeInitRetryAt=performance.now()+8000;
    return false;
  }
}
function resizeThreeRenderer(){
  if(!threeRenderer||!threeWrapper)return;
  const rect=threeWrapper.getBoundingClientRect();
  const w=Math.max(320,Math.floor(rect.width||900));
  const h=Math.max(180,Math.floor(rect.height||w*520/900));
  threeRenderer.setSize(w,h,false);
  threeCamera.aspect=w/h;
  threeCamera.updateProjectionMatrix();
}

function createThreeTexture(kind){
  const T=window.THREE,can=document.createElement('canvas');
  can.width=can.height=256;
  const c=can.getContext('2d');
  const bases={ground:'#62685b',road:'#454a46',concrete:'#777b70',metal:'#46544d',brick:'#786a56',sand:'#9a8968'};
  c.fillStyle=bases[kind]||'#62685b';c.fillRect(0,0,256,256);
  let seed=kind.split('').reduce((v,ch)=>v+ch.charCodeAt(0),17);
  const random=()=>{seed=(seed*9301+49297)%233280;return seed/233280};
  for(let i=0;i<5200;i++){
    const v=random(),x=random()*256,y=random()*256,a=.025+random()*.16;
    c.fillStyle=v>.5?'rgba(235,231,209,'+a+')':'rgba(8,13,11,'+a+')';
    const size=kind==='ground'?1+random()*3:1+random()*2;
    c.fillRect(x,y,size,size);
  }
  if(kind==='concrete'){
    c.strokeStyle='rgba(28,36,32,.24)';c.lineWidth=2;
    [64,128,192].forEach(y=>{c.beginPath();c.moveTo(0,y);c.lineTo(256,y);c.stroke()});
    c.strokeStyle='rgba(210,214,197,.16)';c.lineWidth=1;
    [16,240].forEach(x=>{c.beginPath();c.moveTo(x,0);c.lineTo(x,256);c.stroke()});
    for(let i=0;i<24;i++){const x=random()*256,y=random()*256;c.fillStyle='rgba(28,32,27,.24)';c.fillRect(x,y,2+random()*16,1+random()*3)}
  }else if(kind==='metal'){
    for(let x=10;x<256;x+=22){c.fillStyle='rgba(8,15,13,.22)';c.fillRect(x,0,3,256);c.fillStyle='rgba(218,222,201,.11)';c.fillRect(x+3,0,1,256)}
    c.strokeStyle='rgba(212,218,199,.35)';c.lineWidth=2;
    for(const y of [14,242]){c.beginPath();c.moveTo(0,y);c.lineTo(256,y);c.stroke()}
  }else if(kind==='brick'){
    c.strokeStyle='rgba(31,28,22,.55)';c.lineWidth=4;
    for(let row=0;row<8;row++){
      const y=row*32;c.beginPath();c.moveTo(0,y);c.lineTo(256,y);c.stroke();
      for(let x=(row%2)*32;x<256;x+=64){c.beginPath();c.moveTo(x,y);c.lineTo(x,y+32);c.stroke()}
    }
  }else if(kind==='road'){
    c.strokeStyle='rgba(210,206,174,.08)';c.lineWidth=1;
    for(let y=12;y<256;y+=32){c.beginPath();c.moveTo(0,y);c.lineTo(256,y+random()*5);c.stroke()}
  }
  const texture=new T.CanvasTexture(can);
  texture.colorSpace=T.SRGBColorSpace;
  texture.wrapS=T.RepeatWrapping;texture.wrapT=T.RepeatWrapping;
  texture.anisotropy=4;
  return texture;
}

function createThreeMaterials(){
  const T=window.THREE;
  const ground=createThreeTexture('ground'),road=createThreeTexture('road');
  const concrete=createThreeTexture('concrete'),metal=createThreeTexture('metal'),brick=createThreeTexture('brick'),sand=createThreeTexture('sand');
  return {
    ground:new T.MeshStandardMaterial({map:ground,bumpMap:ground,bumpScale:.16,roughness:.98}),
    road:new T.MeshStandardMaterial({map:road,bumpMap:road,bumpScale:.075,roughness:.96}),
    wallA:new T.MeshStandardMaterial({map:concrete,bumpMap:concrete,bumpScale:.13,roughness:.94}),
    wallB:new T.MeshStandardMaterial({map:metal,bumpMap:metal,bumpScale:.085,roughness:.7,metalness:.28}),
    wallC:new T.MeshStandardMaterial({map:brick,bumpMap:brick,bumpScale:.11,roughness:.98}),
    sand:new T.MeshStandardMaterial({map:sand,bumpMap:sand,bumpScale:.1,roughness:1}),
    dark:new T.MeshStandardMaterial({color:'#202b26',roughness:.85}),
    trim:new T.MeshStandardMaterial({color:'#899184',roughness:.7,metalness:.25}),
    wood:new T.MeshStandardMaterial({color:'#796346',roughness:.9}),
    green:new T.MeshStandardMaterial({color:'#40583d',roughness:1}),
    leaf:new T.MeshStandardMaterial({color:'#38563c',roughness:1}),
    metal:new T.MeshStandardMaterial({color:'#46554e',roughness:.68,metalness:.48}),
    rubber:new T.MeshStandardMaterial({color:'#151b18',roughness:1}),
    bag:new T.MeshStandardMaterial({color:'#9a8a68',roughness:1}),
    red:new T.MeshStandardMaterial({color:'#865044',roughness:.88}),
    blue:new T.MeshStandardMaterial({color:'#405d7d',roughness:.82}),
    skin:new T.MeshStandardMaterial({color:'#9b896f',roughness:.9}),
    helmet:new T.MeshStandardMaterial({color:'#394a3e',roughness:.8}),
    vest:new T.MeshStandardMaterial({color:'#59634f',roughness:.94}),
    visor:new T.MeshStandardMaterial({color:'#172b2b',roughness:.28,metalness:.38}),
    glow:new T.MeshStandardMaterial({color:'#a4f1de',emissive:'#38bda5',emissiveIntensity:1.1,roughness:.28}),
    boss:new T.MeshStandardMaterial({color:'#7f4b3c',roughness:.8})
  };
}

function addThreeMesh(parent,geometry,material,x,y,z,cast=true,receive=true){
  const mesh=new THREE.Mesh(geometry,material);
  mesh.position.set(x,y,z);
  mesh.castShadow=cast;mesh.receiveShadow=receive;
  parent.add(mesh);
  return mesh;
}
function addThreeLimb(parent,from,to,radius,material){
  const T=window.THREE,a=new T.Vector3(...from),b=new T.Vector3(...to);
  const d=new T.Vector3().subVectors(b,a);
  const mesh=new T.Mesh(new T.CylinderGeometry(radius*.82,radius,d.length(),8),material);
  mesh.position.copy(a).add(b).multiplyScalar(.5);
  mesh.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.normalize());
  mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;
}

function buildThreeProp(p){
  const T=window.THREE,M=threeMaterials,g=new T.Group();
  g.position.set(p.x,0,p.y);
  const box=(w,h,d,mat,x=0,y=h/2,z=0)=>addThreeMesh(g,new T.BoxGeometry(w,h,d),mat,x,y,z);
  if(p.type==='crate'){
    box(.82,.74,.82,M.wood,0,.37,0);
    for(let i=0;i<4;i++){
      const z=-.34+i*.22;
      box(.86,.055,.04,M.trim,0,.12+i*.19,z);
    }
    box(.87,.07,.87,M.wood,0,.78,0);
    box(.09,.62,.06,M.dark,-.31,.39,-.43);
    box(.09,.62,.06,M.dark,.31,.39,-.43);
  }else if(p.type==='barrel'){
    addThreeMesh(g,new T.CylinderGeometry(.31,.34,.88,16,1),M.metal,0,.44,0);
    [.2,.68].forEach(y=>addThreeMesh(g,new T.TorusGeometry(.33,.025,6,20),M.trim,0,y,0).rotation.x=Math.PI/2);
    addThreeMesh(g,new T.CylinderGeometry(.27,.27,.018,16),M.dark,0,.89,0);
  }else if(p.type==='lamp'){
    addThreeMesh(g,new T.CylinderGeometry(.035,.055,3.8,8),M.dark,0,1.9,0);
    box(.52,.12,.25,M.dark,.18,3.72,0);
    const light=addThreeMesh(g,new T.BoxGeometry(.34,.13,.24),M.glow,.31,3.58,0,false,false);
    const point=new T.PointLight('#f2d69a',.65,5);point.position.set(.3,3.5,0);g.add(point);if(mode==='STORY')threeStreetLights.push(point);
  }else if(p.type==='tree'||p.type==='bush'){
    if(p.type==='tree'){
      addThreeMesh(g,new T.CylinderGeometry(.11,.17,1.15,7),M.wood,0,.57,0);
      [[0,1.48,0,.62],[-.24,1.22,.12,.42],[.24,1.22,-.12,.44]].forEach(([x,y,z,r])=>{
        const crown=addThreeMesh(g,new T.IcosahedronGeometry(r,1),M.leaf,x,y,z);crown.scale.y=1.12;
      });
    }else{
      [[0,.3,0,.42],[-.23,.25,.08,.31],[.22,.23,-.1,.3]].forEach(([x,y,z,r])=>addThreeMesh(g,new T.IcosahedronGeometry(r,1),M.leaf,x,y,z));
    }
  }else if(p.type==='rock'){
    const rock=addThreeMesh(g,new T.DodecahedronGeometry(.48,0),M.wallA,0,.25,0);rock.scale.set(1.3,.68,.9);
  }else if(p.type==='cactus'){
    addThreeMesh(g,new T.CylinderGeometry(.12,.16,1.45,8),M.green,0,.72,0);
    addThreeMesh(g,new T.CylinderGeometry(.08,.1,.62,8),M.green,-.2,.76,0).rotation.z=Math.PI/2;
    addThreeMesh(g,new T.CylinderGeometry(.08,.1,.52,8),M.green,.28,1.03,0).rotation.z=Math.PI/2;
  }else if(p.type==='sandbag'){
    for(let row=0;row<3;row++)for(let col=0;col<3;col++){
      const bag=addThreeMesh(g,new T.SphereGeometry(.22,10,7),M.bag,(col-1)*.27+(row%2)*.11,.17+row*.21,0);
      bag.scale.set(1.22,.62,.82);
    }
  }else if(p.type==='stump'){
    addThreeMesh(g,new T.CylinderGeometry(.2,.26,.52,9),M.wood,0,.26,0);
    addThreeMesh(g,new T.CylinderGeometry(.2,.2,.025,9),M.bag,0,.53,0);
  }else if(p.type==='barrier'){
    const body=addThreeMesh(g,new T.BoxGeometry(1.18,.48,.34),M.wallA,0,.24,0);body.rotation.z=.04;
    for(const x of [-.38,.38]){
      const stripe=addThreeMesh(g,new T.BoxGeometry(.22,.06,.355),M.sand,x,.24,.006,false,false);stripe.rotation.z=-.24;
    }
  }
  return g;
}

function createThreeSoldier(team,boss){
  const T=window.THREE,M=threeMaterials,g=new T.Group();
  const uniform=team==='BLUE'?M.blue:team==='RED'?M.red:M.dark;
  const vest=boss?M.boss:M.vest;
  const add=(geom,mat,x,y,z)=>addThreeMesh(g,geom,mat,x,y,z);
  const strap=new T.MeshStandardMaterial({color:'#252d27',roughness:.95});
  const fabric=new T.MeshStandardMaterial({color:team==='BLUE'?'#526a83':team==='RED'?'#78524c':'#58604f',roughness:1});
  // Boots, reinforced shins, articulated knees and cloth folds.
  [-.16,.16].forEach(x=>{
    add(new T.BoxGeometry(.24,.17,.38),M.rubber,x,.095,.075);
    add(new T.BoxGeometry(.16,.23,.18),M.dark,x,.28,.04);
    add(new T.CylinderGeometry(.105,.13,.48,10),uniform,x,.48,0);
    add(new T.BoxGeometry(.25,.19,.22),M.dark,x,.58,.045);
    add(new T.BoxGeometry(.22,.13,.055),M.trim,x,.59,.16);
    add(new T.BoxGeometry(.12,.28,.1),fabric,x,.43,-.045);
  });
  // Torso, layered carrier, plate panels, shoulder pads and webbing.
  add(new T.CylinderGeometry(.25,.31,.7,12),uniform,0,1.02,0);
  add(new T.BoxGeometry(.6,.59,.27),vest,0,1.08,.16);
  add(new T.BoxGeometry(.39,.42,.22),M.dark,0,1.12,-.18);
  add(new T.BoxGeometry(.42,.35,.035),M.trim,0,1.13,.31);
  add(new T.BoxGeometry(.34,.27,.045),vest,0,1.13,.335);
  [-.24,.24].forEach(x=>{
    add(new T.SphereGeometry(.15,10,8),vest,x,1.34,.02).scale.set(1,.72,1);
    add(new T.BoxGeometry(.12,.37,.09),strap,x*.72,1.12,.29);
    add(new T.BoxGeometry(.13,.17,.13),M.dark,x,1.0,.33);
    add(new T.BoxGeometry(.12,.18,.11),M.wood,x,1.18,.34);
  });
  for(let row=0;row<2;row++)for(let col=-1;col<=1;col++){
    add(new T.BoxGeometry(.13,.15,.085),M.wood,col*.17,.91+row*.19,.34);
    add(new T.BoxGeometry(.12,.035,.09),M.trim,col*.17,.99+row*.19,.39);
  }
  // Rear pack, radio, side utility pouch and small antenna.
  add(new T.BoxGeometry(.35,.48,.22),M.bag,0,1.13,-.31);
  add(new T.BoxGeometry(.25,.16,.17),M.dark,0,1.38,-.31);
  add(new T.CylinderGeometry(.012,.012,.32,6),M.metal,-.21,1.52,-.28);
  add(new T.BoxGeometry(.13,.26,.13),M.bag,.34,1.05,-.02);
  // Head, helmet shell, rim, goggles, headset and chin strap.
  add(new T.SphereGeometry(.16,14,10),M.skin,0,1.57,.015);
  add(new T.SphereGeometry(.2,16,10),M.helmet,0,1.69,0).scale.set(1.12,.74,1.04);
  add(new T.BoxGeometry(.32,.045,.22),M.trim,0,1.62,.13);
  add(new T.BoxGeometry(.28,.07,.055),M.visor,0,1.58,.17);
  [-.19,.19].forEach(x=>{
    add(new T.BoxGeometry(.075,.14,.12),M.dark,x,1.56,0);
    add(new T.CylinderGeometry(.035,.035,.09,8),M.trim,x,1.55,.04);
  });
  add(new T.BoxGeometry(.06,.12,.035),strap,0,1.48,.16);
  // Sleeves, elbow pads, gloves and wrist details.
  addThreeLimb(g,[-.3,1.28,0],[-.43,.88,.15],.115,uniform);
  addThreeLimb(g,[.3,1.28,0],[.4,.91,.22],.115,uniform);
  [-.43,.4].forEach((x,i)=>{
    const z=i?.22:.15;
    add(new T.SphereGeometry(.12,10,8),M.dark,x,.99,z).scale.set(1,.75,1);
    add(new T.SphereGeometry(.11,10,8),M.rubber,x,.84,z+.04);
    add(new T.BoxGeometry(.12,.055,.12),M.trim,x,.78,z+.04);
  });
  // Additional human-shaped silhouette details: neck, face profile,
  // articulated joints, knee guards, fabric seams and utility equipment.
  add(new T.CylinderGeometry(.085,.095,.16,10),M.skin,0,1.46,.015);
  add(new T.SphereGeometry(.115,12,9),M.skin,0,1.57,.105).scale.set(.9,1.08,.72);
  const faceShadow=new T.MeshStandardMaterial({color:'#403b34',roughness:1});
  add(new T.BoxGeometry(.13,.035,.018),faceShadow,0,1.61,.19);
  add(new T.BoxGeometry(.07,.025,.018),M.dark,-.045,1.635,.19);
  add(new T.BoxGeometry(.07,.025,.018),M.dark,.045,1.635,.19);
  add(new T.BoxGeometry(.08,.045,.025),M.skin,0,1.535,.19);
  // Helmet straps and side-mounted headset.
  add(new T.BoxGeometry(.035,.19,.035),strap,-.145,1.56,.09);
  add(new T.BoxGeometry(.035,.19,.035),strap,.145,1.56,.09);
  add(new T.BoxGeometry(.09,.08,.07),M.dark,-.205,1.56,.015);
  add(new T.CylinderGeometry(.045,.045,.035,10),M.trim,-.205,1.56,.06).rotation.z=Math.PI/2;
  // Knee guards, ankle cuffs and layered thigh panels.
  [-.16,.16].forEach(x=>{
    add(new T.SphereGeometry(.125,10,8),M.vest,x,.59,.17).scale.set(1,.82,.55);
    add(new T.BoxGeometry(.15,.045,.035),M.trim,x,.57,.245);
    add(new T.BoxGeometry(.16,.09,.12),fabric,x,.78,.08);
    add(new T.TorusGeometry(.105,.018,6,12),strap,x,.31,.01);
  });
  // Chest buckles, radio controls, shoulder stitching and extra pouches.
  for(const x of [-.19,0,.19]){
    add(new T.BoxGeometry(.035,.12,.025),M.dark,x,1.13,.37);
    add(new T.BoxGeometry(.045,.035,.028),M.trim,x,1.19,.39);
  }
  add(new T.BoxGeometry(.16,.2,.06),M.dark,.34,1.25,.18);
  add(new T.BoxGeometry(.1,.06,.02),M.trim,.34,1.31,.22);
  add(new T.CylinderGeometry(.018,.018,.22,8),M.metal,.36,1.48,-.28);
  add(new T.BoxGeometry(.2,.12,.08),M.bag,-.34,.99,.05);
  g.userData.baseY=0;
  g.userData.animSeed=Math.random()*Math.PI*2;
  g.userData.isBoss=!!boss;
  return g;
}

function createThreePegasus(){
  const T=window.THREE,M=threeMaterials,g=new T.Group();
  const white=new T.MeshStandardMaterial({color:'#d9e3e8',roughness:.72});
  const dark=new T.MeshStandardMaterial({color:'#273540',roughness:.85});
  addThreeMesh(g,new T.SphereGeometry(.42,14,10),white,0,1.35,0).scale.set(1.35,.72,.68);
  addThreeMesh(g,new T.CylinderGeometry(.14,.2,.65,10),white,.4,1.66,0).rotation.z=-.5;
  addThreeMesh(g,new T.SphereGeometry(.21,12,8),white,.61,1.9,.02);
  addThreeMesh(g,new T.SphereGeometry(.22,12,8),dark,.62,2.03,0).scale.set(1,.48,1);
  [-.24,.24].forEach(x=>addThreeLimb(g,[x,1.15,0],[x-.03,.2,.02],.065,dark));
  const wingMat=new T.MeshStandardMaterial({color:'#b9cbd4',roughness:.82,side:T.DoubleSide});
  const wings=[];
  [-1,1].forEach(side=>{
    const wing=addThreeMesh(g,new T.PlaneGeometry(.8,.54),wingMat,-.02,1.6,side*.42);
    wing.rotation.y=side*.55;wing.rotation.x=side*.18;wing.rotation.z=side*.34;
    wings.push({mesh:wing,side,base:wing.rotation.z});
  });
  g.userData.wings=wings;
  return g;
}

function createStoryPedestrian(seed){
  const T=window.THREE,g=new T.Group();
  const shirts=['#58766f','#65718b','#a07856','#7a665e','#647a55','#8b5e68','#b0a080','#4f687e'];
  const pants=['#343c43','#454a52','#5c554a','#394a45'];
  const hair=['#292a27','#4c3b30','#79705c','#242a31'];
  const mat=(color,roughness=.92)=>new T.MeshStandardMaterial({color,roughness});
  const shirt=mat(shirts[seed%shirts.length]),trousers=mat(pants[(seed*3)%pants.length]),skin=mat(['#d0a47e','#9c7255','#e0bb99','#76533e'][seed%4]),hairMat=mat(hair[(seed*5)%hair.length]),shoe=mat('#202725');
  const add=(geometry,material,x,y,z)=>addThreeMesh(g,geometry,material,x,y,z,false,true);
  add(new T.CylinderGeometry(.2,.25,.58,10),shirt,0,1.17,0);
  add(new T.BoxGeometry(.34,.22,.24),trousers,0,.82,0);
  add(new T.CylinderGeometry(.075,.08,.13,8),skin,0,1.52,0);
  add(new T.SphereGeometry(.145,12,10),skin,0,1.68,0);
  add(new T.SphereGeometry(.15,12,8),hairMat,0,1.77,-.025).scale.set(1,.56,1);
  add(new T.BoxGeometry(.22,.035,.025),hairMat,0,1.69,.137);
  const legs=[],arms=[];
  [-1,1].forEach(side=>{
    const leg=new T.Group();leg.position.set(side*.12,.72,0);g.add(leg);
    addThreeMesh(leg,new T.CylinderGeometry(.075,.095,.42,8),trousers,0,-.2,0,false,true);
    addThreeMesh(leg,new T.BoxGeometry(.19,.1,.29),shoe,0,-.44,.065,false,true);
    legs.push(leg);
    const arm=new T.Group();arm.position.set(side*.26,1.4,0);g.add(arm);
    addThreeMesh(arm,new T.CylinderGeometry(.065,.085,.39,8),shirt,0,-.18,0,false,true);
    addThreeMesh(arm,new T.SphereGeometry(.073,8,6),skin,0,-.39,.015,false,true);
    arms.push(arm);
  });
  if(seed%3===0){
    const bag=add(new T.BoxGeometry(.25,.32,.13),mat('#6a6555'),0,1.12,-.2);
    bag.rotation.x=-.08;
  }
  return {group:g,legs,arms};
}
function updateStoryPopulation(dt){
  storyPedestrians.forEach(person=>{
    const target=person.route[person.waypoint];
    const dx=target[0]-person.group.position.x,dz=target[1]-person.group.position.z;
    const distance=Math.hypot(dx,dz);
    if(distance<.11)person.waypoint=(person.waypoint+1)%person.route.length;
    else{
      const step=Math.min(distance,person.speed*dt);
      person.group.position.x+=dx/distance*step;
      person.group.position.z+=dz/distance*step;
      person.group.rotation.y=Math.atan2(dx,dz);
      person.phase+=dt*7;
      const swing=Math.sin(person.phase)*.48;
      person.legs[0].rotation.x=swing;person.legs[1].rotation.x=-swing;
      person.arms[0].rotation.x=-swing*.55;person.arms[1].rotation.x=swing*.55;
    }
  });
  storyTraffic.forEach(vehicle=>{
    vehicle.group.position.x+=vehicle.trafficDirection*vehicle.trafficSpeed*dt;
    if(vehicle.group.position.x>vehicle.trafficMax)vehicle.trafficDirection=-1;
    if(vehicle.group.position.x<vehicle.trafficMin)vehicle.trafficDirection=1;
    vehicle.group.rotation.y=vehicle.trafficDirection>0?-Math.PI/2:Math.PI/2;
    vehicle.wheels.forEach(wheel=>{wheel.rotation.x+=vehicle.trafficDirection*vehicle.trafficSpeed*dt*2.2;});
  });
}
function buildThreeWorld(){
  if(!threeRenderer||!threeScene)return;
  if(threeRoot){threeScene.remove(threeRoot)}
  threeRoot=new THREE.Group();threeScene.add(threeRoot);
  threeEnemyModels.clear();threePlayerModels.clear();threeBoltModels.clear();
  threeClouds=[];storyVehicles=[];storyTraffic=[];storyPedestrians=[];activeStoryVehicle=null;threeStreetLights=[];threeMissionMarker=null;threeStoryAvatar=null;storyPickups=[];storyRaceCheckpoints=[];storyRaceActive=false;storyRaceIndex=0;
  if(storyRainLines&&threeScene){threeScene.remove(storyRainLines);if(storyRainGeometry)storyRainGeometry.dispose();if(storyRainLines.material)storyRainLines.material.dispose();storyRainLines=null;storyRainGeometry=null;}

  const skyColors={ATTACK:'#718b91',ADVANCE:'#c5ad87',DEFENSE:'#71847f',SURVIVAL:'#668174','BATTLE ROYALE':'#83939a',STORY:'#82969d'};
  const fogColors={ATTACK:'#9fa99d',ADVANCE:'#cdb78e',DEFENSE:'#8d9d8c',SURVIVAL:'#8da28a','BATTLE ROYALE':'#b2b3a3',STORY:'#b7c1bd'};
  const key=mode==='DUEL'||mode==='5V5'?'ATTACK':mode;
  const sky=skyColors[key]||skyColors.ATTACK, fog=fogColors[key]||fogColors.ATTACK;
  threeScene.background=new THREE.Color(sky);
  threeScene.fog=new THREE.Fog(fog,mode==='STORY'?115:16,mode==='STORY'?430:34);

  threeMaterials.ground.map.repeat.set(mode==='STORY'?75:30,mode==='STORY'?75:30);
  threeMaterials.ground.bumpMap.repeat.set(mode==='STORY'?75:30,mode==='STORY'?75:30);
  const worldCenter=mode==='STORY'?50:12;
  const worldSpan=mode==='STORY'?180:100;
  const plane=addThreeMesh(threeRoot,new THREE.PlaneGeometry(worldSpan,worldSpan),threeMaterials.ground,worldCenter,0,worldCenter,false,true);
  plane.rotation.x=-Math.PI/2;
  if(mode==='STORY'){
    const districtRoad=new THREE.MeshStandardMaterial({map:createThreeTexture('road'),roughness:.98});
    const roadLanes=[8,20,32,44,56,68,80,92];
    const roadSidewalkTex=createThreeTexture('concrete');
    roadSidewalkTex.repeat.set(22,2);
    const sidewalkMat=new THREE.MeshStandardMaterial({map:roadSidewalkTex,bumpMap:roadSidewalkTex,bumpScale:.045,roughness:.98});
    const curbMat=new THREE.MeshStandardMaterial({color:'#a5a59a',roughness:.94});
    const lanePaint=new THREE.MeshStandardMaterial({color:'#d8c77e',roughness:.92});
    const crosswalkPaint=new THREE.MeshStandardMaterial({color:'#deded3',roughness:.9});
    roadLanes.forEach(lane=>{
      const horizontal=addThreeMesh(threeRoot,new THREE.PlaneGeometry(98,2),districtRoad,50,.022,lane,false,true);horizontal.rotation.x=-Math.PI/2;
      const vertical=addThreeMesh(threeRoot,new THREE.PlaneGeometry(2,98),districtRoad,lane,.023,50,false,true);vertical.rotation.x=-Math.PI/2;
      // Continuous pavement strips and raised kerbs on both sides of every street.
      for(const side of [-1,1]){
        const offset=side*1.5;
        const pavementH=addThreeMesh(threeRoot,new THREE.PlaneGeometry(98,1),sidewalkMat,50,.034,lane+offset,false,true);pavementH.rotation.x=-Math.PI/2;
        const pavementV=addThreeMesh(threeRoot,new THREE.PlaneGeometry(1,98),sidewalkMat,lane+offset,.035,50,false,true);pavementV.rotation.x=-Math.PI/2;
        addThreeMesh(threeRoot,new THREE.BoxGeometry(98,.14,.09),curbMat,50,.075,lane+side,false,true);
        addThreeMesh(threeRoot,new THREE.BoxGeometry(.09,.14,98),curbMat,lane+side,.075,50,false,true);
      }
    });
    // Correct longitudinal centre markings (not transverse bars), instanced to
    // keep the expanded street network inexpensive to render.
    const dashGeo=new THREE.BoxGeometry(.92,.014,.052);
    const horizontalDashes=new THREE.InstancedMesh(dashGeo,lanePaint,600);
    const verticalDashes=new THREE.InstancedMesh(dashGeo,lanePaint,600);
    const markerDummy=new THREE.Object3D();
    let hDashCount=0,vDashCount=0;
    for(const lane of roadLanes){
      for(let p=3;p<98;p+=3.8){
        if(roadLanes.some(c=>Math.abs(c-p)<2.5))continue;
        markerDummy.position.set(p,.038,lane);markerDummy.rotation.set(0,0,0);markerDummy.scale.set(1,1,1);markerDummy.updateMatrix();
        horizontalDashes.setMatrixAt(hDashCount++,markerDummy.matrix);
        markerDummy.position.set(lane,.038,p);markerDummy.rotation.set(0,Math.PI/2,0);markerDummy.updateMatrix();
        verticalDashes.setMatrixAt(vDashCount++,markerDummy.matrix);
      }
    }
    horizontalDashes.count=hDashCount;verticalDashes.count=vDashCount;
    horizontalDashes.instanceMatrix.needsUpdate=true;verticalDashes.instanceMatrix.needsUpdate=true;
    threeRoot.add(horizontalDashes,verticalDashes);
    // Zebra crossings at the four approaches of each grid intersection.
    const crossingGeo=new THREE.BoxGeometry(.15,.016,1.78);
    const crossings=new THREE.InstancedMesh(crossingGeo,crosswalkPaint,900);
    let crossingCount=0;
    for(const x of roadLanes)for(const z of roadLanes){
      for(const side of [-1,1])for(let stripe=0;stripe<3;stripe++){
        const px=x+side*(1.35+stripe*.23);
        markerDummy.position.set(px,.041,z);markerDummy.rotation.set(0,0,0);markerDummy.scale.set(1,1,1);markerDummy.updateMatrix();
        crossings.setMatrixAt(crossingCount++,markerDummy.matrix);
        const pz=z+side*(1.35+stripe*.23);
        markerDummy.position.set(x,.041,pz);markerDummy.rotation.set(0,Math.PI/2,0);markerDummy.updateMatrix();
        crossings.setMatrixAt(crossingCount++,markerDummy.matrix);
      }
    }
    crossings.count=crossingCount;crossings.instanceMatrix.needsUpdate=true;threeRoot.add(crossings);
    // Rows of street trees soften long building facades without blocking roads.
    const treeTrunks=new THREE.InstancedMesh(new THREE.CylinderGeometry(.065,.095,1.55,7),new THREE.MeshStandardMaterial({color:'#574637',roughness:1}),160);
    const treeCrowns=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.58,1),new THREE.MeshStandardMaterial({color:'#49694b',roughness:1}),160);
    let treeCount=0;
    for(const lane of roadLanes)for(const p of [14,38,62,86]){
      for(const side of [-1,1]){
        const spots=[[p,lane+side*1.5],[lane+side*1.5,p]];
        for(const [x,z] of spots){
          markerDummy.position.set(x,.78,z);markerDummy.rotation.set(0,0,0);markerDummy.scale.set(1,1,1);markerDummy.updateMatrix();
          treeTrunks.setMatrixAt(treeCount,markerDummy.matrix);
          markerDummy.position.set(x,1.9,z);markerDummy.scale.set(1,1.28,1);markerDummy.updateMatrix();
          treeCrowns.setMatrixAt(treeCount,markerDummy.matrix);
          treeCount++;
        }
      }
    }
    treeTrunks.count=treeCount;treeCrowns.count=treeCount;
    treeTrunks.instanceMatrix.needsUpdate=true;treeCrowns.instanceMatrix.needsUpdate=true;
    threeRoot.add(treeTrunks,treeCrowns);
    // Street lamps at alternating blocks, with emissive fixtures for night scenes.
    const lampPoleMat=new THREE.MeshStandardMaterial({color:'#303a38',metalness:.58,roughness:.55});
    const lampGlowMat=new THREE.MeshStandardMaterial({color:'#f1d8a4',emissive:'#c99b53',emissiveIntensity:1.1,roughness:.35});
    const lampPoles=new THREE.InstancedMesh(new THREE.CylinderGeometry(.035,.06,3.5,8),lampPoleMat,96);
    const lampHeads=new THREE.InstancedMesh(new THREE.BoxGeometry(.62,.09,.16),lampGlowMat,96);
    let lampCount=0;
    for(const lane of roadLanes)for(const p of [26,74])for(const side of [-1,1]){
      const horizontal=lampCount%2===0;
      const x=horizontal?p:lane+side*1.5;
      const z=horizontal?lane+side*1.5:p;
      markerDummy.position.set(x,1.75,z);markerDummy.rotation.set(0,0,0);markerDummy.scale.set(1,1,1);markerDummy.updateMatrix();
      lampPoles.setMatrixAt(lampCount,markerDummy.matrix);
      markerDummy.position.set(x+.24,3.42,z);markerDummy.rotation.set(0,horizontal?0:Math.PI/2,0);markerDummy.scale.set(1,1,1);markerDummy.updateMatrix();
      lampHeads.setMatrixAt(lampCount,markerDummy.matrix);
      lampCount++;
    }
    lampPoles.count=lampCount;lampHeads.count=lampCount;
    lampPoles.instanceMatrix.needsUpdate=true;lampHeads.instanceMatrix.needsUpdate=true;
    threeRoot.add(lampPoles,lampHeads);
  }
  // A broad road bed and weathered center markings follow each operation's layout.
  const roadMat=new THREE.MeshStandardMaterial({map:createThreeTexture('road'),roughness:.98});
  const axis=currentTheme.roadAxis;
  if(axis==='cross'||axis==='horizontal'){
    const span=mode==='STORY'?98:24,center=mode==='STORY'?50:12;
    const road=addThreeMesh(threeRoot,new THREE.PlaneGeometry(span,mode==='STORY'?4.1:2.5),roadMat,center,.012,center-.5,false,true);road.rotation.x=-Math.PI/2;
  }
  if(axis==='cross'){
    const span=mode==='STORY'?98:24,center=mode==='STORY'?50:12;
    const road=addThreeMesh(threeRoot,new THREE.PlaneGeometry(mode==='STORY'?4.1:2.5,span),roadMat,center,.014,center,false,true);road.rotation.x=-Math.PI/2;
  }
  const lineMat=new THREE.MeshStandardMaterial({color:'#c7b887',roughness:1});
  if(axis!=='none'){
    const center=mode==='STORY'?50:12,span=mode==='STORY'?94:22;
    const lines=axis==='cross'?[{x:center,z:center-.5,w:.075,d:span},{x:center,z:center,w:span,d:.075}]:[{x:center,z:center-.5,w:span,d:.075}];
    lines.forEach(v=>{addThreeMesh(threeRoot,new THREE.BoxGeometry(v.w,.012,v.d),lineMat,v.x,.025,v.z,false,false);});
  }

  const wallGeo=new THREE.BoxGeometry(1,3.4,1);
  const topMat=new THREE.MeshStandardMaterial({color:'#879083',roughness:.9});
  if(mode==='STORY'){
    // Build complete urban building masses from the logical collision blocks.
    // Collision remains the original grid; this is a visual-only upgrade.
    // Partition occupied map tiles into actual filled rectangles. A flood-fill
    // bounding box accidentally swallowed streets and trapped the camera inside
    // one enormous building; this keeps every street opening genuinely open.
    const used=Array.from({length:map.length},()=>Array(map[0].length).fill(false));
    const blocks=[];
    for(let y=1;y<map.length-1;y++)for(let x=1;x<map[y].length-1;x++){
      if(map[y][x]==='0'||used[y][x])continue;
      const material=map[y][x];
      let width=0;
      while(x+width<map[0].length-1&&!used[y][x+width]&&map[y][x+width]===material)width++;
      let depth=1,extend=true;
      while(y+depth<map.length-1&&extend){
        for(let dx=0;dx<width;dx++)if(used[y+depth][x+dx]||map[y+depth][x+dx]!==material){extend=false;break;}
        if(extend)depth++;
      }
      for(let dy=0;dy<depth;dy++)for(let dx=0;dx<width;dx++)used[y+dy][x+dx]=true;
      blocks.push({x,z:y,w:width,d:depth,material});
    }
    const facadeConcrete=createThreeTexture('concrete');
    const facadeBrick=createThreeTexture('brick');
    const facadeMats=[
      new THREE.MeshStandardMaterial({map:facadeConcrete,bumpMap:facadeConcrete,bumpScale:.12,roughness:.94}),
      new THREE.MeshStandardMaterial({map:facadeBrick,bumpMap:facadeBrick,bumpScale:.1,roughness:.97}),
      new THREE.MeshStandardMaterial({color:'#77766d',roughness:.9,metalness:.04})
    ];
    const glass=new THREE.MeshStandardMaterial({color:'#263b43',metalness:.38,roughness:.22,emissive:'#172b32',emissiveIntensity:.32});
    const litGlass=new THREE.MeshStandardMaterial({color:'#b49b69',emissive:'#9a743d',emissiveIntensity:.48,roughness:.38,metalness:.12});
    const trim=new THREE.MeshStandardMaterial({color:'#b2aa96',roughness:.72});
    const darkTrim=new THREE.MeshStandardMaterial({color:'#303a3a',roughness:.78,metalness:.22});
    blocks.forEach((b,index)=>{
      const seed=(b.x*73+b.z*131+b.w*17+b.d*29+index*19)>>>0;
      const rand=()=>{const v=Math.sin(seed+index*9.71+rand.n++*12.9898)*43758.5453;return v-Math.floor(v)};rand.n=0;
      const floors=3+Math.floor(rand()*4),height=floors*2.45+.9;
      const w=Math.max(.92,b.w-.06),d=Math.max(.92,b.d-.06),cx=b.x+b.w/2,cz=b.z+b.d/2;
      const material=facadeMats[(index+(b.material==='2'?1:b.material==='3'?2:0))%facadeMats.length];
      const building=new THREE.Group();building.position.set(cx,0,cz);threeRoot.add(building);
      addThreeMesh(building,new THREE.BoxGeometry(w,height,d),material,0,height/2,0,true,true);
      addThreeMesh(building,new THREE.BoxGeometry(w+.12,.2,d+.12),darkTrim,0,.12,0,true,true);
      // Floor bands and recessed window bays on all four street-facing sides.
      for(let floor=0;floor<floors;floor++){
        const y=1.18+floor*2.45;
        addThreeMesh(building,new THREE.BoxGeometry(w+.035,.09,d+.035),trim,0,y+.43,0,false,true);
        const cols=Math.max(2,Math.floor(w/.48));
        for(let col=0;col<cols;col++){
          const px=-w/2+(col+.5)*w/cols;
          const paneMat=rand()>.77?litGlass:glass;
          for(const side of [-1,1]){
            addThreeMesh(building,new THREE.BoxGeometry(Math.min(.42,w/cols*.68),1.22,.045),paneMat,px,y,side*(d/2+.019),false,false);
            addThreeMesh(building,new THREE.BoxGeometry(.34,.045,.06),darkTrim,px,y-.64,side*(d/2+.035),false,false);
          }
        }
        const rows=Math.max(2,Math.floor(d/.52));
        for(let col=0;col<rows;col++){
          const pz=-d/2+(col+.5)*d/rows;
          for(const side of [-1,1]){
            addThreeMesh(building,new THREE.BoxGeometry(.045,1.22,Math.min(.42,d/rows*.68)),rand()>.8?litGlass:glass,side*(w/2+.019),y,pz,false,false);
          }
        }
      }
      // Rooftop parapet, service core, vents and a water tank make silhouettes less box-like.
      addThreeMesh(building,new THREE.BoxGeometry(w+.18,.28,d+.18),trim,0,height+.12,0,true,true);
      addThreeMesh(building,new THREE.BoxGeometry(w*.34,.9,d*.32),material,-w*.19,height+.68,-d*.12,true,true);
      for(let vent=0;vent<3;vent++){
        const vx=(vent-1)*w*.27;
        addThreeMesh(building,new THREE.BoxGeometry(.28,.24,.32),darkTrim,vx,height+.38,d*.28,true,true);
      }
      if(b.w>=3||b.d>=3){
        const sign=new THREE.MeshStandardMaterial({color:index%2?'#a77e4b':'#597a7d',emissive:index%2?'#5c3518':'#163c42',emissiveIntensity:.22,roughness:.5});
        addThreeMesh(building,new THREE.BoxGeometry(Math.min(1.5,w*.55),.22,.07),sign,0,.55,d/2+.045,false,false);
      }
    });
    // Architectural pass: entrances, balconies, awnings, fire escapes and rooftop services.
    const doorMat=new THREE.MeshStandardMaterial({color:'#292f2c',roughness:.78});
    const awningMats=['#6d493b','#536a68','#9a8054'].map(color=>new THREE.MeshStandardMaterial({color,roughness:.86}));
    blocks.forEach((b,index)=>{
      const w=Math.max(.92,b.w-.06),d=Math.max(.92,b.d-.06),cx=b.x+b.w/2,cz=b.z+b.d/2;
      const seed=(b.x*97+b.z*53+index*31)>>>0;
      const rand=n=>{const v=Math.sin(seed+n*78.233)*43758.5453;return v-Math.floor(v)};
      const floors=3+Math.floor(rand(0)*4),height=floors*2.45+.9;
      const frontZ=cz+d/2+.055,frontX=cx-w/2-.055;
      // Ground-floor shopfronts with a recessed door and broad display glazing.
      addThreeMesh(threeRoot,new THREE.BoxGeometry(Math.min(1.35,w*.42),2.05,.075),doorMat,cx,1.02,frontZ,false,false);
      addThreeMesh(threeRoot,new THREE.BoxGeometry(Math.min(1.55,w*.5),1.72,.045),glass,cx+(rand(1)-.5)*.2,1.04,frontZ+.045,false,false);
      if(w>1.7){
        const awning=addThreeMesh(threeRoot,new THREE.BoxGeometry(Math.min(1.55,w*.7),.12,.62),awningMats[index%awningMats.length],cx,2.18,frontZ+.28,false,false);
        awning.rotation.x=-.08;
      }
      // External air-conditioning units and small service pipes.
      for(let unit=0;unit<Math.min(3,Math.max(1,Math.floor(w/1.25)));unit++){
        const ux=cx-w*.34+unit*w*.34;
        addThreeMesh(threeRoot,new THREE.BoxGeometry(.24,.2,.19),darkTrim,ux,2.8,frontZ+.08,false,false);
        addThreeMesh(threeRoot,new THREE.BoxGeometry(.14,.035,.018),trim,ux,2.8,frontZ+.18,false,false);
      }
      // Narrow balconies on selected upper floors.
      if(index%3!==1&&w>1.25){
        const floorY=2.6+rand(2)*2.45;
        addThreeMesh(threeRoot,new THREE.BoxGeometry(Math.min(1.05,w*.62),.07,.38),darkTrim,cx,floorY,frontZ+.16,false,true);
        addThreeMesh(threeRoot,new THREE.BoxGeometry(Math.min(1.05,w*.62),.055,.045),trim,cx,floorY+.52,frontZ+.34,false,false);
        for(let rail=0;rail<5;rail++)addThreeMesh(threeRoot,new THREE.BoxGeometry(.025,.32,.025),trim,cx-Math.min(1.05,w*.62)/2+.08+rail*.2,floorY+.26,frontZ+.34,false,false);
      }
      // Side-wall fire escape ladder and landings.
      if(index%4===0&&d>1.5){
        const sideX=cx+w/2+.07;
        for(let floor=1;floor<=3;floor++){
          const fy=floor*2.45;
          addThreeMesh(threeRoot,new THREE.BoxGeometry(.42,.055,.62),darkTrim,sideX,fy,cz,false,false);
          addThreeMesh(threeRoot,new THREE.BoxGeometry(.035,.55,.035),trim,sideX-.18,fy+.27,cz+.25,false,false);
          addThreeMesh(threeRoot,new THREE.BoxGeometry(.035,.55,.035),trim,sideX+.18,fy+.27,cz+.25,false,false);
        }
      }
      // Roof water tank, antenna and exhaust stacks.
      if(index%2===0){
        addThreeMesh(threeRoot,new THREE.CylinderGeometry(.22,.24,.48,12),darkTrim,cx+w*.22,height+.48,cz-d*.2,true,true);
        addThreeMesh(threeRoot,new THREE.CylinderGeometry(.012,.012,.9,6),trim,cx-w*.22,height+.55,cz+d*.18,false,false);
      }
    });

    // Distant city skyline beyond the playable district gives the camera
    // a continuous urban horizon instead of a flat empty backdrop.
    const skylineMats=['#596765','#65716c','#4c5d5e','#77786c'].map(color=>new THREE.MeshStandardMaterial({color,roughness:.98}));
    const skylineGlass=new THREE.MeshStandardMaterial({color:'#9b9d8a',emissive:'#555b50',emissiveIntensity:.18,roughness:.6});
    for(let i=0;i<30;i++){
      const angle=i/30*Math.PI*2,rad=31+(i%4)*1.7;
      const x=50+Math.cos(angle)*rad,z=50+Math.sin(angle)*rad;
      const w=1.7+(i%4)*.52,d=1.5+(i%3)*.45,h=5.5+(i*7%9)*1.15;
      const tower=new THREE.Group();tower.position.set(x,0,z);threeRoot.add(tower);
      const mat=skylineMats[i%skylineMats.length];
      addThreeMesh(tower,new THREE.BoxGeometry(w,h,d),mat,0,h/2,0,false,true);
      addThreeMesh(tower,new THREE.BoxGeometry(w+.12,.22,d+.12),threeMaterials.dark,0,h+.1,0,false,false);
      for(let floor=1;floor<h/1.5;floor++){
        const yy=floor*1.5;
        for(const side of [-1,1]){
          addThreeMesh(tower,new THREE.BoxGeometry(w*.72,.22,.025),skylineGlass,0,yy,side*(d/2+.014),false,false);
          addThreeMesh(tower,new THREE.BoxGeometry(.025,.22,d*.65),skylineGlass,side*(w/2+.014),yy,0,false,false);
        }
      }
    }
    // Small landscaped public squares: layered planters, shrubs, benches and
    // low path lights. Keep their footprints at the edges of the open plaza.
    const planterStone=new THREE.MeshStandardMaterial({color:'#77796e',roughness:.96});
    const soilMat=new THREE.MeshStandardMaterial({color:'#403b30',roughness:1});
    const shrubMat=new THREE.MeshStandardMaterial({color:'#52664c',roughness:1});
    const pathGlow=new THREE.MeshStandardMaterial({color:'#e5d2a0',emissive:'#a17b43',emissiveIntensity:.55});
    [[46.35,46.45],[53.65,46.45],[46.35,53.55],[53.65,53.55]].forEach(([x,z],i)=>{
      addThreeMesh(threeRoot,new THREE.BoxGeometry(1.45,.22,1.15),planterStone,x,.12,z,false,true);
      addThreeMesh(threeRoot,new THREE.BoxGeometry(1.25,.12,.95),soilMat,x,.27,z,false,true);
      for(let k=0;k<5;k++){
        const bush=addThreeMesh(threeRoot,new THREE.IcosahedronGeometry(.22+(k%2)*.045,1),shrubMat,x+(k%3-1)*.32,.48+(k%2)*.06,z+(Math.floor(k/3)-.5)*.34,false,true);
        bush.scale.y=.8;
      }
      addThreeMesh(threeRoot,new THREE.BoxGeometry(.12,.16,.12),pathGlow,x+(i%2?-.78:.78),.12,z,false,false);
    });
    // More varied facade accents: vertical pilasters, rooftop skylights and
    // illuminated shop signs make the blocks less like repeated plain boxes.
    const facadeAccent=new THREE.MeshStandardMaterial({color:'#9c927c',roughness:.82});
    const roofGlass=new THREE.MeshStandardMaterial({color:'#354a50',metalness:.35,roughness:.25,emissive:'#172c32',emissiveIntensity:.2});
    blocks.forEach((b,index)=>{
      const w=Math.max(.92,b.w-.06),d=Math.max(.92,b.d-.06),cx=b.x+b.w/2,cz=b.z+b.d/2;
      const floors=3+((b.x*3+b.z*5+index)%4),height=floors*2.45+.9;
      const frontZ=cz+d/2+.065;
      if(w>1.35){
        for(const side of [-1,1]){
          const x=cx+side*(w/2-.11);
          addThreeMesh(threeRoot,new THREE.BoxGeometry(.09,height*.88,.08),facadeAccent,x,height*.48,frontZ,false,false);
        }
      }
      if(index%3===0){
        addThreeMesh(threeRoot,new THREE.BoxGeometry(w*.42,.09,d*.38),roofGlass,cx,height+.28,cz,false,false);
        addThreeMesh(threeRoot,new THREE.BoxGeometry(w*.42,.07,.06),facadeAccent,cx,height+.34,cz-d*.19,false,false);
      }
    });

    // A more complete street layer: lamps, traffic signals, bins, benches and planted trees.
    const poleMat=new THREE.MeshStandardMaterial({color:'#303b39',metalness:.62,roughness:.52});
    const warmLamp=new THREE.MeshStandardMaterial({color:'#f4d9a2',emissive:'#d69b4b',emissiveIntensity:1.15,roughness:.35});
    const streetFurniture=[
      [46.95,47.55,'lamp'],[53.05,47.55,'lamp'],[46.95,52.45,'lamp'],[53.05,52.45,'lamp'],
      [43.4,48.1,'bin'],[56.5,51.8,'bin'],[44.8,52.1,'bench'],[55.2,47.8,'bench'],
      [47.25,46.5,'tree'],[52.7,53.5,'tree'],[42.8,53.1,'tree'],[57.2,46.4,'tree']
    ];
    streetFurniture.forEach(([x,z,type],i)=>{
      if(type==='lamp'){
        addThreeMesh(threeRoot,new THREE.CylinderGeometry(.035,.055,4.2,8),poleMat,x,2.1,z,true,true);
        addThreeMesh(threeRoot,new THREE.BoxGeometry(.72,.07,.09),poleMat,x+.28,4.12,z,false,false);
        addThreeMesh(threeRoot,new THREE.BoxGeometry(.28,.12,.2),warmLamp,x+.58,4.04,z,false,false);
        const glow=new THREE.PointLight('#f3d7a1',.42,5);glow.position.set(x+.58,3.92,z);threeRoot.add(glow);threeStreetLights.push(glow);
      }else if(type==='bin'){
        addThreeMesh(threeRoot,new THREE.CylinderGeometry(.16,.19,.55,12),threeMaterials.dark,x,.28,z,true,true);
        addThreeMesh(threeRoot,new THREE.CylinderGeometry(.2,.2,.045,12),poleMat,x,.57,z,false,false);
      }else if(type==='bench'){
        addThreeMesh(threeRoot,new THREE.BoxGeometry(.9,.09,.28),threeMaterials.wood,x,.48,z,true,true);
        addThreeMesh(threeRoot,new THREE.BoxGeometry(.9,.38,.07),threeMaterials.wood,x,.7,z-.12,true,true);
        for(const dx of [-.32,.32])addThreeMesh(threeRoot,new THREE.BoxGeometry(.06,.46,.06),poleMat,x+dx,.25,z,true,true);
      }else{
        addThreeMesh(threeRoot,new THREE.CylinderGeometry(.08,.13,1.25,8),threeMaterials.wood,x,.62,z);
        for(let k=0;k<4;k++){
          const crown=addThreeMesh(threeRoot,new THREE.IcosahedronGeometry(.38+(k%2)*.08,1),threeMaterials.leaf,x+(k%2-.5)*.24,1.55+(k===3?.18:0),z+(k<2?.16:-.16));
          crown.scale.set(1,1.35,1);
        }
        addThreeMesh(threeRoot,new THREE.CylinderGeometry(.42,.48,.08,12),threeMaterials.dark,x,.07,z,false,true);
      }
    });
    // Traffic-light heads at the main intersection.
    [[47.35,48.05],[52.55,51.95]].forEach(([x,z])=>{
      addThreeMesh(threeRoot,new THREE.CylinderGeometry(.035,.05,3.25,8),poleMat,x,1.62,z);
      addThreeMesh(threeRoot,new THREE.BoxGeometry(.2,.62,.18),threeMaterials.dark,x,3.12,z,false,false);
      ['#d74d42','#d8b34c','#5b9a68'].forEach((color,i)=>{
        const signal=new THREE.MeshStandardMaterial({color,emissive:color,emissiveIntensity:i===2?.5:.12});
        addThreeMesh(threeRoot,new THREE.SphereGeometry(.055,10,8),signal,x,3.32-i*.2,z+.1,false,false);
      });
    });

    // Pavement strips, kerbs, crosswalks and street furniture define the boulevard.
    const curbMat=new THREE.MeshStandardMaterial({color:'#aaa99c',roughness:.95});
    const sidewalkMat=new THREE.MeshStandardMaterial({color:'#777b73',roughness:.98});
    const stripeMat=new THREE.MeshStandardMaterial({color:'#d5d0b9',roughness:.9});
    for(const z of [9.85,13.15]){
      addThreeMesh(threeRoot,new THREE.BoxGeometry(24,.13,.48),sidewalkMat,12,.055,z,false,true);
      addThreeMesh(threeRoot,new THREE.BoxGeometry(24,.16,.075),curbMat,12,.09,z+(z<12?.25:-.25),false,true);
    }
    for(const x of [9.85,14.15]){
      addThreeMesh(threeRoot,new THREE.BoxGeometry(.48,.13,24),sidewalkMat,x,.055,12,false,true);
      addThreeMesh(threeRoot,new THREE.BoxGeometry(.075,.16,24),curbMat,x+(x<12?.25:-.25),.09,12,false,true);
    }
    for(const z of [10.75,13.25])for(let i=0;i<7;i++){
      addThreeMesh(threeRoot,new THREE.BoxGeometry(.22,.012,.72),stripeMat,8.9+i*.34,.026,z,false,false);
    }
    // Faded parking bays and patched asphalt give the boulevard a lived-in surface.
    const parkingLine=new THREE.MeshStandardMaterial({color:'#b6b29c',roughness:1,transparent:true,opacity:.62});
    for(const z of [9.82,14.18])for(let i=0;i<4;i++){
      const x=5.1+i*1.02;
      addThreeMesh(threeRoot,new THREE.BoxGeometry(.035,.012,.92),parkingLine,x,.027,z,false,false);
    }
    const asphaltPatch=new THREE.MeshStandardMaterial({color:'#3c423f',roughness:1});
    [[10.2,8.9,.42,.18],[13.6,15.2,.3,.14],[18.1,11.1,.5,.12],[6.2,12.8,.24,.16]].forEach(([x,z,w,d])=>{
      const patch=addThreeMesh(threeRoot,new THREE.PlaneGeometry(w,d),asphaltPatch,x,.023,z,false,false);
      patch.rotation.x=-Math.PI/2;patch.rotation.z=.12;
    });
    // Parked cars are detailed static environmental props, kept off the main walking lanes.
    const carPaints=['#343f43','#68716a','#7b493b','#a18a65','#263c50'];
    const tireMat=threeMaterials.rubber,windowMat=glass;
    const carSpots=[{x:7.55,z:10.25,a:Math.PI/2},{x:16.35,z:13.7,a:-Math.PI/2},{x:3.15,z:14.35,a:0},{x:20.75,z:9.45,a:Math.PI}];
    carSpots.forEach((p,i)=>{
      const car=new THREE.Group();car.position.set(p.x,.05,p.z);car.rotation.y=p.a;threeRoot.add(car);
      const paint=new THREE.MeshStandardMaterial({color:carPaints[i%carPaints.length],roughness:.42,metalness:.48});
      addThreeMesh(car,new THREE.BoxGeometry(1.55,.43,.78),paint,0,.48,0,true,true);
      addThreeMesh(car,new THREE.BoxGeometry(.82,.38,.68),paint,-.08,.86,0,true,true);
      addThreeMesh(car,new THREE.BoxGeometry(.72,.27,.7),windowMat,-.08,.87,0,false,false);
      // Windscreen, rear glass, door seams, mirrors, bumpers and grille.
      addThreeMesh(car,new THREE.BoxGeometry(.035,.27,.64),windowMat,.34,.87,0,false,false);
      addThreeMesh(car,new THREE.BoxGeometry(.035,.25,.64),windowMat,-.49,.87,0,false,false);
      for(const side of [-1,1]){
        addThreeMesh(car,new THREE.BoxGeometry(.72,.012,.012),threeMaterials.dark,-.04,.57,side*.397,false,false);
        addThreeMesh(car,new THREE.BoxGeometry(.12,.07,.055),threeMaterials.dark,.22,.72,side*.42,false,false);
        addThreeMesh(car,new THREE.BoxGeometry(.2,.11,.08),threeMaterials.dark,.79,.35,side*.0,false,false);
        addThreeMesh(car,new THREE.BoxGeometry(.18,.1,.08),threeMaterials.dark,-.79,.35,side*.0,false,false);
      }
      addThreeMesh(car,new THREE.BoxGeometry(.12,.17,.035),threeMaterials.dark,.79,.48,0,false,false);
      addThreeMesh(car,new THREE.BoxGeometry(.38,.09,.025),threeMaterials.dark,.795,.4,0,false,false);
      for(const x of [-.52,.52])for(const z of [-.4,.4]){
        addThreeMesh(car,new THREE.CylinderGeometry(.17,.17,.12,16),tireMat,x,.25,z).rotation.z=Math.PI/2;
        addThreeMesh(car,new THREE.CylinderGeometry(.075,.075,.125,12),threeMaterials.trim,x,.25,z).rotation.z=Math.PI/2;
      }
      for(const z of [-.27,.27]){
        addThreeMesh(car,new THREE.BoxGeometry(.08,.12,.13),litGlass,.79,.52,z,false,false);
        addThreeMesh(car,new THREE.BoxGeometry(.07,.1,.13),threeMaterials.red,-.79,.52,z,false,false);
      }
    });
  }else{
    for(let y=0;y<map.length;y++)for(let x=0;x<map[y].length;x++){
      const tile=map[y][x];if(tile==='0')continue;
      const side=tile==='2'?threeMaterials.wallB:tile==='3'?threeMaterials.wallC:threeMaterials.wallA;
      const wall=new THREE.Mesh(wallGeo,[side,side,topMat,threeMaterials.dark,side,side]);
      wall.position.set(x+.5,1.7,y+.5);wall.castShadow=true;wall.receiveShadow=true;threeRoot.add(wall);
      addThreeMesh(threeRoot,new THREE.BoxGeometry(1.015,.14,1.015),threeMaterials.dark,x+.5,.08,y+.5);
    }
  }
  if(mode==='STORY'){
    // District-wide street pass: continuous curb edges, sidewalk slabs and
    // carefully spaced street details follow the actual walkable map cells.
    const curbStone=new THREE.MeshStandardMaterial({color:'#96978d',roughness:.96});
    const pavementStone=new THREE.MeshStandardMaterial({color:'#777d75',roughness:.98});
    const pavementSeam=new THREE.MeshStandardMaterial({color:'#424a45',roughness:1});
    const roadMark=new THREE.MeshStandardMaterial({color:'#d1c59a',roughness:.95});
    const poleSteel=new THREE.MeshStandardMaterial({color:'#303b38',metalness:.58,roughness:.58});
    const lampGlass=new THREE.MeshStandardMaterial({color:'#f3d9a4',emissive:'#e0b66c',emissiveIntensity:.95,roughness:.32});
    const isOpen=(x,z)=>x>=1&&z>=1&&x<map[0].length-1&&z<map.length-1&&map[Math.floor(z)]&&map[Math.floor(z)][Math.floor(x)]==='0';
    const nearWall=(x,z)=>wall(x+1,z)||wall(x-1,z)||wall(x,z+1)||wall(x,z-1);
    // Tile-edge sidewalks never cover the center of a passage.
    for(let z=1;z<map.length-1;z++)for(let x=1;x<map[0].length-1;x++){
      if(!isOpen(x+.5,z+.5)||!nearWall(x+.5,z+.5))continue;
      const edges=[
        {dx:0,dz:-.43,w:.94,d:.12},
        {dx:0,dz:.43,w:.94,d:.12},
        {dx:-.43,dz:0,w:.12,d:.94},
        {dx:.43,dz:0,w:.12,d:.94}
      ];
      edges.forEach((e,edge)=>{
        const nx=x+.5+(edge===0?0:edge===1?0:edge===2?-.5:.5);
        const nz=z+.5+(edge===0?-.5:edge===1?.5:0);
        const adjacent=wall(nx,nz);
        if(!adjacent)return;
        addThreeMesh(threeRoot,new THREE.BoxGeometry(e.w,.055,e.d),pavementStone,x+.5+e.dx,.045,z+.5+e.dz,false,true);
        if((x+z+edge)%3===0){
          addThreeMesh(threeRoot,new THREE.BoxGeometry(e.w*.82,.008,.012),pavementSeam,x+.5+e.dx,.075,z+.5+e.dz,false,false);
        }
      });
    }
    // Four broad connected avenues make the district read as an open city,
    // rather than a single enclosed combat corridor.
    const avenueMat=new THREE.MeshStandardMaterial({color:'#30383a',roughness:.96});
    [[12,6.5,22,1.85],[12,17.5,22,1.85],[5.5,12,1.85,22],[16.5,12,1.85,22]].forEach(([x,z,w,d])=>{
      addThreeMesh(threeRoot,new THREE.PlaneGeometry(w,d),avenueMat,x,.018,z,false,true).rotation.x=-Math.PI/2;
    });
    // Dashed lane guides and crosswalks mark the connected road grid.
    for(let n=0;n<8;n++){
      const p=2.2+n*2.65;
      for(const z of [6.5,11.5,17.5])addThreeMesh(threeRoot,new THREE.BoxGeometry(.075,.012,.58),roadMark,p,.03,z,false,false);
      for(const x of [5.5,11.5,16.5])addThreeMesh(threeRoot,new THREE.BoxGeometry(.58,.012,.075),roadMark,x,.03,p,false,false);
    }
    for(const [cx,cz,horizontal] of [[5.5,6.5,true],[16.5,6.5,true],[5.5,17.5,true],[16.5,17.5,true]]){
      for(let k=0;k<5;k++){
        const stripe=addThreeMesh(threeRoot,new THREE.BoxGeometry(horizontal?.12:.9,.012,horizontal?.9:.12),roadMark,cx+(horizontal?(k-2)*.2:0),.035,cz+(horizontal?0:(k-2)*.2),false,false);
      }
    }
    // Small urban details are seeded from map coordinates, so every visit is stable.
    for(let z=2;z<22;z++)for(let x=2;x<22;x++){
      if(!isOpen(x+.5,z+.5)||!nearWall(x+.5,z+.5))continue;
      const seed=(x*127+z*311)%97;
      if(seed%13===0){
        const px=x+.5,pz=z+.5;
        addThreeMesh(threeRoot,new THREE.CylinderGeometry(.035,.052,2.75,8),poleSteel,px,.0+1.375,pz,true,true);
        addThreeMesh(threeRoot,new THREE.BoxGeometry(.48,.065,.09),poleSteel,px+.18,2.68,pz,false,false);
        addThreeMesh(threeRoot,new THREE.BoxGeometry(.22,.105,.17),lampGlass,px+.39,2.61,pz,false,false);
      }else if(seed%19===0){
        const px=x+.5,pz=z+.5;
        addThreeMesh(threeRoot,new THREE.CylinderGeometry(.12,.15,.46,12),threeMaterials.dark,px,.23,pz,true,true);
        addThreeMesh(threeRoot,new THREE.CylinderGeometry(.16,.16,.035,12),poleSteel,px,.47,pz,false,false);
      }else if(seed%23===0){
        const px=x+.5,pz=z+.5;
        addThreeMesh(threeRoot,new THREE.CylinderGeometry(.07,.11,.72,8),threeMaterials.wood,px,.36,pz,true,true);
        for(let k=0;k<3;k++){
          const crown=addThreeMesh(threeRoot,new THREE.IcosahedronGeometry(.34+(k%2)*.08,1),threeMaterials.leaf,px+(k-1)*.17,1.03+(k%2)*.14,pz+(k%2?-.12:.12),true,true);
          crown.scale.set(1,1.22,1);
        }
      }
    }
    // Parked city traffic: compact low-poly vehicles with separate glass,
    // bumpers, lights and wheels. They are visual set dressing, not blockers.
    const carPaint=[
      new THREE.MeshStandardMaterial({color:'#344b50',metalness:.42,roughness:.34}),
      new THREE.MeshStandardMaterial({color:'#77736a',metalness:.38,roughness:.4}),
      new THREE.MeshStandardMaterial({color:'#6b4938',metalness:.35,roughness:.42}),
      new THREE.MeshStandardMaterial({color:'#d0c6a8',metalness:.32,roughness:.38})
    ];
    const carGlass=new THREE.MeshStandardMaterial({color:'#192d34',metalness:.42,roughness:.2});
    const rubber=new THREE.MeshStandardMaterial({color:'#171b1b',roughness:.96});
    const alloy=new THREE.MeshStandardMaterial({color:'#9b9d94',metalness:.72,roughness:.3});
    const headlamp=new THREE.MeshStandardMaterial({color:'#f4dfad',emissive:'#d7b66c',emissiveIntensity:.65});
    const tailLamp=new THREE.MeshStandardMaterial({color:'#8b2924',emissive:'#54100d',emissiveIntensity:.35});
    const addParkedCar=(x,z,rotation,colorIndex)=>{
      const car=new THREE.Group();car.position.set(x,.04,z);car.rotation.y=rotation;car.scale.set(2.15,1.35,2.55);threeRoot.add(car);
      const vehicle={group:car,wheels:[],speed:0,vehicleType:'CAR'};
      const paint=carPaint[colorIndex%carPaint.length];
      addThreeMesh(car,new THREE.BoxGeometry(.82,.34,1.48),paint,0,.43,0,true,true);
      addThreeMesh(car,new THREE.BoxGeometry(.7,.27,.76),carGlass,0,.72,-.08,false,false);
      addThreeMesh(car,new THREE.BoxGeometry(.76,.1,.34),paint,0,.64,.48,true,true);
      addThreeMesh(car,new THREE.BoxGeometry(.76,.1,.26),paint,0,.64,-.55,true,true);
      addThreeMesh(car,new THREE.BoxGeometry(.86,.12,.12),alloy,0,.3,.72,false,false);
      addThreeMesh(car,new THREE.BoxGeometry(.86,.12,.12),alloy,0,.3,-.72,false,false);
      for(const side of [-1,1])for(const end of [-.48,.48]){
        const wheel=addThreeMesh(car,new THREE.CylinderGeometry(.16,.16,.09,12),rubber,side*.42,.29,end,true,true);
        wheel.rotation.z=Math.PI/2;vehicle.wheels.push(wheel);
        addThreeMesh(car,new THREE.CylinderGeometry(.075,.075,.095,10),alloy,side*.425,.29,end,false,false).rotation.z=Math.PI/2;
      }
      for(const side of [-1,1]){
        addThreeMesh(car,new THREE.BoxGeometry(.13,.09,.045),headlamp,side*.25,.48,-.755,false,false);
        addThreeMesh(car,new THREE.BoxGeometry(.13,.09,.045),tailLamp,side*.25,.48,.755,false,false);
        addThreeMesh(car,new THREE.BoxGeometry(.12,.06,.12),carGlass,side*.46,.68,-.34,false,false);
      }
      addThreeMesh(car,new THREE.BoxGeometry(.12,.12,.08),paint,.48,.76,.18,false,false);
      return vehicle;
    };
    const addParkedTruck=(x,z,rotation)=>{
      const g=new THREE.Group();g.position.set(x,.04,z);g.rotation.y=rotation;g.scale.set(2.05,1.75,2.8);threeRoot.add(g);
      const vehicle={group:g,wheels:[],speed:0,vehicleType:'TRUCK'};
      const cargo=new THREE.MeshStandardMaterial({color:'#68756c',metalness:.18,roughness:.72});
      const cab=new THREE.MeshStandardMaterial({color:'#a7a18d',metalness:.28,roughness:.42});
      addThreeMesh(g,new THREE.BoxGeometry(.98,.28,2.45),rubber,0,.27,0,true,true);
      addThreeMesh(g,new THREE.BoxGeometry(.94,.84,1.05),cargo,0,.83,.58,true,true);
      addThreeMesh(g,new THREE.BoxGeometry(.88,.66,.7),cab,0,.72,-.72,true,true);
      addThreeMesh(g,new THREE.BoxGeometry(.78,.39,.035),carGlass,0,.91,-1.08,false,false);
      addThreeMesh(g,new THREE.BoxGeometry(.98,.1,.12),alloy,0,.37,-1.2,false,false);
      for(const side of [-1,1])for(const end of [-.78,.82]){
        const wheel=addThreeMesh(g,new THREE.CylinderGeometry(.19,.19,.11,12),rubber,side*.49,.23,end,true,true);
        wheel.rotation.z=Math.PI/2;vehicle.wheels.push(wheel);
      }
      return vehicle;
    };
    const addParkedBus=(x,z,rotation)=>{
      const g=new THREE.Group();g.position.set(x,.04,z);g.rotation.y=rotation;g.scale.set(2.15,2.1,2.85);threeRoot.add(g);
      const vehicle={group:g,wheels:[],speed:0,vehicleType:'BUS'};
      const body=new THREE.MeshStandardMaterial({color:'#d2c7a4',metalness:.22,roughness:.42});
      const stripe=new THREE.MeshStandardMaterial({color:'#466875',metalness:.28,roughness:.38});
      addThreeMesh(g,new THREE.BoxGeometry(1.02,.92,2.9),body,0,.91,0,true,true);
      addThreeMesh(g,new THREE.BoxGeometry(1.035,.18,2.7),stripe,0,.51,0,false,false);
      for(let side of [-1,1])for(let i=0;i<5;i++){
        addThreeMesh(g,new THREE.BoxGeometry(.025,.37,.42),carGlass,side*.515,1.05,-1.02+i*.5,false,false);
      }
      addThreeMesh(g,new THREE.BoxGeometry(.78,.43,.04),carGlass,0,1.12,-1.47,false,false);
      addThreeMesh(g,new THREE.BoxGeometry(.82,.38,.04),carGlass,0,1.1,1.47,false,false);
      for(const side of [-1,1])for(const end of [-.94,.94]){
        const wheel=addThreeMesh(g,new THREE.CylinderGeometry(.2,.2,.12,14),rubber,side*.51,.27,end,true,true);
        wheel.rotation.z=Math.PI/2;vehicle.wheels.push(wheel);
      }
      return vehicle;
    };
    const addParkedMotorcycle=(x,z,rotation)=>{
      const g=new THREE.Group();g.position.set(x,.04,z);g.rotation.y=rotation;g.scale.set(1.5,1.25,1.5);threeRoot.add(g);
      const vehicle={group:g,wheels:[],speed:0,vehicleType:'MOTORCYCLE'};
      const frame=new THREE.MeshStandardMaterial({color:'#9c5038',metalness:.55,roughness:.32});
      addThreeMesh(g,new THREE.BoxGeometry(.16,.16,.92),frame,0,.43,0,true,true);
      addThreeMesh(g,new THREE.BoxGeometry(.32,.28,.45),carPaint[1],0,.68,-.12,true,true);
      addThreeMesh(g,new THREE.BoxGeometry(.25,.09,.4),rubber,0,.77,.35,false,false);
      addThreeMesh(g,new THREE.BoxGeometry(.08,.42,.08),alloy,0,.47,-.48,false,false);
      for(const end of [-.53,.53]){
        const wheel=addThreeMesh(g,new THREE.CylinderGeometry(.18,.18,.1,14),rubber,0,.2,end,true,true);
        wheel.rotation.z=Math.PI/2;vehicle.wheels.push(wheel);
      }
      addThreeMesh(g,new THREE.SphereGeometry(.105,10,8),headlamp,0,.67,-.57,false,false);
      return vehicle;
    };
    const addParkedBicycle=(x,z,rotation)=>{
      const g=new THREE.Group();g.position.set(x,.04,z);g.rotation.y=rotation;g.scale.set(1.45,1.35,1.55);threeRoot.add(g);
      const vehicle={group:g,wheels:[],speed:0,vehicleType:'BICYCLE'};
      const frame=new THREE.MeshStandardMaterial({color:'#7c9180',metalness:.58,roughness:.34});
      for(const end of [-.56,.56]){
        const wheel=addThreeMesh(g,new THREE.TorusGeometry(.19,.026,8,18),rubber,0,.2,end,false,true);
        wheel.rotation.y=Math.PI/2;vehicle.wheels.push(wheel);
      }
      addThreeMesh(g,new THREE.BoxGeometry(.045,.045,.68),frame,0,.46,0,false,false);
      addThreeMesh(g,new THREE.BoxGeometry(.045,.36,.045),frame,0,.38,-.28,false,false).rotation.x=-.42;
      addThreeMesh(g,new THREE.BoxGeometry(.045,.36,.045),frame,0,.38,.28,false,false).rotation.x=.42;
      addThreeMesh(g,new THREE.BoxGeometry(.25,.055,.08),rubber,0,.69,.06,false,false);
      addThreeMesh(g,new THREE.BoxGeometry(.12,.045,.09),rubber,0,.78,.28,false,false);
      addThreeMesh(g,new THREE.BoxGeometry(.32,.035,.035),alloy,0,.72,-.4,false,false);
      return vehicle;
    };
    // Extra drivable vehicle classes for the open city.
    storyVehicles.push(addParkedTruck(31.5,19.5,-Math.PI/2));
    storyVehicles.push(addParkedBus(67.5,43.5,Math.PI/2));
    storyVehicles.push(addParkedMotorcycle(79.5,79.5,Math.PI/2));
    storyVehicles.push(addParkedBicycle(19.5,79.5,Math.PI/2));
    // Original fictional city cars are now fully drivable in Story mode.
    // One is parked beside the campaign spawn; others line the main avenues.
    [[52.2,49.5,-Math.PI/2,0],[43.5,49.5,Math.PI/2,1],[56.5,50.5,-Math.PI/2,2]].forEach(v=>storyVehicles.push(addParkedCar(v[0],v[1],v[2],v[3])));
    // Moving city traffic follows the wide avenue lanes around downtown.
    [[41.5,43.5,1,2.3,0],[58.5,44.5,-1,2.0,1],[41.5,55.5,1,2.5,2],[58.5,56.5,-1,2.2,3]].forEach(([x,z,direction,speed,color])=>{
      const vehicle=addParkedCar(x,z,direction>0?-Math.PI/2:Math.PI/2,color);
      vehicle.isTraffic=true;vehicle.trafficDirection=direction;vehicle.trafficSpeed=speed;
      vehicle.trafficMin=40.5;vehicle.trafficMax=59.5;vehicle.group.position.y=.04;
      storyVehicles.push(vehicle);storyTraffic.push(vehicle);
    });
    // Civilian walkers use the four open pedestrian plazas in the city centre.
    const pedestrianRoutes=[
      [[46.5,46.5],[47.5,46.5],[47.5,48.5],[46.5,48.5]],
      [[51.5,46.5],[53.5,46.5],[53.5,48.5],[51.5,48.5]],
      [[46.5,52.5],[47.5,52.5],[47.5,54.5],[46.5,54.5]],
      [[51.5,52.5],[53.5,52.5],[53.5,54.5],[51.5,54.5]]
    ];
    pedestrianRoutes.forEach((route,routeIndex)=>{
      for(let walker=0;walker<2;walker++){
        const person=createStoryPedestrian(routeIndex*2+walker);
        const path=walker?route.slice().reverse():route.slice();
        const offset=walker?.16:-.16;
        const waypoints=path.map(([x,z])=>[x+offset,z-offset]);
        person.group.position.set(waypoints[0][0],0,waypoints[0][1]);
        threeRoot.add(person.group);
        storyPedestrians.push({...person,route:waypoints,waypoint:1,speed:.42+(routeIndex+walker)%3*.12,phase:(routeIndex*2+walker)*1.7});
      }
    });
    // Traffic signal heads at major crossings.
    const signalHousing=new THREE.MeshStandardMaterial({color:'#202a29',roughness:.78,metalness:.22});
    const signalRed=new THREE.MeshStandardMaterial({color:'#a53a2e',emissive:'#8a1e16',emissiveIntensity:.6});
    const signalAmber=new THREE.MeshStandardMaterial({color:'#c18a39',emissive:'#8d5a18',emissiveIntensity:.45});
    const signalGreen=new THREE.MeshStandardMaterial({color:'#477e5b',emissive:'#245d39',emissiveIntensity:.45});
    [[9.1,6.05],[14.9,6.95],[9.1,17.05],[14.9,18.0]].forEach(([x,z])=>{
      addThreeMesh(threeRoot,new THREE.CylinderGeometry(.035,.05,2.65,8),poleSteel,x,1.325,z,true,true);
      addThreeMesh(threeRoot,new THREE.BoxGeometry(.22,.62,.18),signalHousing,x,2.42,z,false,false);
      [signalRed,signalAmber,signalGreen].forEach((mat,i)=>addThreeMesh(threeRoot,new THREE.SphereGeometry(.055,8,6),mat,x,2.62-i*.19,z-.095,false,false));
    });
    // Transit stop, wayfinding and street-level storefront details.
    const signBlue=new THREE.MeshStandardMaterial({color:'#315b68',roughness:.55,metalness:.18});
    const signWhite=new THREE.MeshStandardMaterial({color:'#e8e5d8',roughness:.7});
    const busGlass=new THREE.MeshStandardMaterial({color:'#8da7a5',transparent:true,opacity:.24,roughness:.18,metalness:.12,depthWrite:false});
    const stop=new THREE.Group();stop.position.set(8.35,0,10.18);threeRoot.add(stop);
    addThreeMesh(stop,new THREE.BoxGeometry(.055,2.15,.055),poleSteel,-.36,1.075,0,true,true);
    addThreeMesh(stop,new THREE.BoxGeometry(.58,.72,.07),signBlue,-.36,1.85,0,false,false);
    addThreeMesh(stop,new THREE.BoxGeometry(.42,.52,.018),signWhite,-.36,1.85,.045,false,false);
    addThreeMesh(stop,new THREE.BoxGeometry(1.55,.07,.52),poleSteel,.5,1.55,0,true,true);
    addThreeMesh(stop,new THREE.BoxGeometry(1.55,.055,.045),poleSteel,.5,.92,.23,false,false);
    for(const x of [-.22,1.22]){
      addThreeMesh(stop,new THREE.BoxGeometry(.045,.62,.045),poleSteel,x,1.2,0,true,true);
      addThreeMesh(stop,new THREE.BoxGeometry(.045,1.2,.025),busGlass,x,.88,-.18,false,false);
    }
    addThreeMesh(stop,new THREE.BoxGeometry(1.35,.08,.36),threeMaterials.wood,.5,.48,.04,true,true);
    for(const x of [.05,.95])addThreeMesh(stop,new THREE.BoxGeometry(.055,.45,.055),poleSteel,x,.24,.04,true,true);
    // Direction signs on the boulevard corners.
    [[9.2,9.55,1],[14.8,14.45,-1]].forEach(([x,z,dir])=>{
      addThreeMesh(threeRoot,new THREE.CylinderGeometry(.035,.05,2.35,8),poleSteel,x,1.175,z,true,true);
      addThreeMesh(threeRoot,new THREE.BoxGeometry(.72,.2,.055),signBlue,x+dir*.27,2.08,z,false,false);
      addThreeMesh(threeRoot,new THREE.BoxGeometry(.08,.08,.065),signWhite,x+dir*.55,2.08,z,false,false);
      addThreeMesh(threeRoot,new THREE.BoxGeometry(.5,.035,.045),signWhite,x+dir*.25,1.92,z,false,false);
    });
    // Small street kiosks and utility cabinets are placed beside, not across, routes.
    [[6.9,10.15],[17.1,13.85],[8.6,15.95],[15.4,8.05]].forEach(([x,z],i)=>{
      if(wall(x,z))return;
      const cabinet=new THREE.Group();cabinet.position.set(x,0,z);threeRoot.add(cabinet);
      addThreeMesh(cabinet,new THREE.BoxGeometry(.48,.82,.34),i%2?threeMaterials.dark:signBlue,0,.41,0,true,true);
      addThreeMesh(cabinet,new THREE.BoxGeometry(.32,.035,.018),signWhite,0,.61,.18,false,false);
      addThreeMesh(cabinet,new THREE.BoxGeometry(.08,.08,.02),poleSteel,.15,.34,.18,false,false);
      addThreeMesh(cabinet,new THREE.BoxGeometry(.52,.045,.38),poleSteel,0,.84,0,false,false);
    });
    // Drain channels and tactile paving make crossings and sidewalks more legible.
    const tactile=new THREE.MeshStandardMaterial({color:'#b5a982',roughness:.95});
    for(const [x,z,vertical] of [[9.25,10.35,false],[14.75,13.65,false],[10.35,9.25,true],[13.65,14.75,true]]){
      const pad=addThreeMesh(threeRoot,new THREE.BoxGeometry(vertical?.72:.12,.018,vertical?.12:.72),tactile,x,.045,z,false,false);
      for(let k=0;k<5;k++){
        const bump=addThreeMesh(threeRoot,new THREE.SphereGeometry(.022,6,5),signWhite,x+(vertical?(k-2)*.13:0),.061,z+(vertical?0:(k-2)*.13),false,false);
      }
    }
    // A low traffic refuge island at the intersection edge.
    // Use the district-pass materials declared in this same Story scope.
    addThreeMesh(threeRoot,new THREE.BoxGeometry(.38,.11,1.35),curbStone,12,.07,9.15,false,true);
    for(let k=0;k<3;k++)addThreeMesh(threeRoot,new THREE.BoxGeometry(.18,.015,.08),roadMark,12,.135,8.7+k*.42,false,false);

    // A planted pocket park in the central square adds a readable landmark.
    const parkBed=addThreeMesh(threeRoot,new THREE.BoxGeometry(2.1,.09,1.25),new THREE.MeshStandardMaterial({color:'#53664a',roughness:1}),8.55,.05,15.35,false,true);
    for(const [x,z] of [[7.85,15.05],[8.55,15.05],[9.25,15.05],[8.2,15.75],[8.9,15.75]]){
      addThreeMesh(threeRoot,new THREE.IcosahedronGeometry(.28,1),threeMaterials.leaf,x,.43,z,true,true).scale.y=1.25;
    }
    for(const [x,z] of [[7.95,14.45],[9.15,14.45]]){
      addThreeMesh(threeRoot,new THREE.BoxGeometry(.78,.08,.25),threeMaterials.wood,x,.48,z,true,true);
      addThreeMesh(threeRoot,new THREE.BoxGeometry(.78,.34,.06),threeMaterials.wood,x,.68,z-.1,true,true);
      for(const dx of [-.28,.28])addThreeMesh(threeRoot,new THREE.BoxGeometry(.05,.42,.05),poleSteel,x+dx,.24,z,true,true);
    }
  }

  if(mode==='STORY'){
    // Distant skyline extends the visual city beyond the playable mission block.
    const skylineGroup=new THREE.Group();threeRoot.add(skylineGroup);
    const skylineGlass=new THREE.MeshStandardMaterial({color:'#34474c',roughness:.42,metalness:.28,emissive:'#1b2b30',emissiveIntensity:.12});
    const skylineStone=new THREE.MeshStandardMaterial({color:'#65716e',roughness:.92});
    const skylineLit=new THREE.MeshStandardMaterial({color:'#b49b69',emissive:'#9a743d',emissiveIntensity:.38,roughness:.42});
    let skylineIndex=0;
    const addTower=(x,z,w,d,h)=>{
      const tower=new THREE.Group();tower.position.set(x,0,z);skylineGroup.add(tower);
      addThreeMesh(tower,new THREE.BoxGeometry(w,h,d),skylineIndex%3===0?skylineStone:skylineStone,0,h/2,0,false,true);
      addThreeMesh(tower,new THREE.BoxGeometry(w+.12,.22,d+.12),skylineStone,0,h+.08,0,false,true);
      const rows=Math.max(4,Math.floor(h/1.2)),cols=Math.max(2,Math.floor(w/.55));
      for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
        const wx=-w/2+(col+.5)*w/cols,wy=.65+row*1.05;
        const pane=skylineIndex%4===0&&row%5===2?skylineLit:skylineGlass;
        addThreeMesh(tower,new THREE.BoxGeometry(Math.min(.25,w/cols*.62),.48,.025),pane,wx,wy,d/2+.014,false,false);
      }
      addThreeMesh(tower,new THREE.BoxGeometry(w*.28,.65,d*.3),skylineStone,w*.18,h+.42,-d*.12,false,false);
      skylineIndex++;
    };
    for(let i=0;i<8;i++){
      const x=-13+i*7.2,z=-13-(i%3)*2.2,w=3.4+(i%3)*.8,d=3.1+(i%2)*.9,h=8+(i%5)*2.6;
      addTower(x,z,w,d,h);
    }
    for(let i=0;i<8;i++){
      const x=-13+i*7.2,z=37+(i%3)*2.1,w=3.2+(i%4)*.55,d=3.4,h=9+(i%4)*2.2;
      addTower(x,z,w,d,h);
    }
    for(let i=0;i<5;i++){
      addTower(-15-(i%2)*2,2+i*5,3.8,3.5,10+(i%3)*3);
      addTower(39+(i%2)*2,1+i*5,4.1,3.4,11+(i%4)*2);
    }
    // Slow, layered cloud banks add scale and atmospheric depth to the open city.
    const cloudMat=new THREE.MeshStandardMaterial({color:'#edf0e8',roughness:1,transparent:true,opacity:.2,depthWrite:false});
    for(let i=0;i<7;i++){
      const cloud=new THREE.Group();
      const x=-18+i*9.5,z=-12-(i%3)*5;
      cloud.position.set(x,13+(i%3)*1.4,z);
      const pieces=4+(i%3);
      for(let k=0;k<pieces;k++){
        const puff=new THREE.Mesh(new THREE.SphereGeometry(1,10,7),cloudMat);
        puff.scale.set(2.4+(k%2)*.8,.32+(k%3)*.12,1.05+(k%2)*.25);
        puff.position.set((k-(pieces-1)/2)*1.45,(k%2)*.12,(k%3)*.18);
        cloud.add(puff);
      }
      threeRoot.add(cloud);threeClouds.push({mesh:cloud,baseX:x,speed:.12+(i%3)*.035});
    }

    // Manhole covers, storm drains and short safety bollards along the curb.
    const iron=new THREE.MeshStandardMaterial({color:'#303a36',metalness:.72,roughness:.62});
    const ironEdge=new THREE.MeshStandardMaterial({color:'#68716a',metalness:.62,roughness:.7});
    [[8.7,11.1],[15.2,12.1],[11.1,9.2],[12.8,14.7]].forEach(([x,z])=>{
      addThreeMesh(threeRoot,new THREE.CylinderGeometry(.24,.24,.035,20),iron,x,.035,z,false,true);
      for(let k=0;k<8;k++){
        const angle=k*Math.PI/4;
        const groove=addThreeMesh(threeRoot,new THREE.BoxGeometry(.018,.008,.34),ironEdge,x+Math.cos(angle)*.03,.056,z+Math.sin(angle)*.03,false,false);
        groove.rotation.y=angle;
      }
    });
    [[8.55,9.8],[15.45,14.2],[9.8,8.8],[14.2,15.2]].forEach(([x,z])=>{
      addThreeMesh(threeRoot,new THREE.BoxGeometry(.42,.025,.12),iron,x,.035,z,false,true);
      for(let k=0;k<6;k++)addThreeMesh(threeRoot,new THREE.BoxGeometry(.018,.012,.1),ironEdge,x-.17+k*.068,.055,z,false,false);
    });
    [[8.55,10.25],[15.45,13.75],[9.8,8.35],[14.2,15.65]].forEach(([x,z])=>{
      addThreeMesh(threeRoot,new THREE.CylinderGeometry(.07,.09,.62,10),iron,x,.31,z,true,true);
      addThreeMesh(threeRoot,new THREE.CylinderGeometry(.075,.075,.045,10),ironEdge,x,.61,z,false,false);
    });

    // Distant rooftop silhouettes and water towers soften the horizon line.
    for(let i=0;i<10;i++){
      const x=-8+i*4.2,z=i%2===0?-9:33;
      addThreeMesh(skylineGroup,new THREE.CylinderGeometry(.42,.48,.95,12),skylineStone,x,7+(i%3)*1.7,z,false,false);
      addThreeMesh(skylineGroup,new THREE.CylinderGeometry(.5,.5,.08,12),skylineStone,x,7.5+(i%3)*1.7,z,false,false);
    }
  }

  scenery.forEach(p=>threeRoot.add(buildThreeProp(p)));

  // Small environmental debris is placed deterministically, away from the player's spawn.
  for(let i=0;i<100;i++){
    const x=((i*37)%221)/10+.8,z=((i*71)%221)/10+.8;
    if(wall(x,z))continue;
    const pebble=addThreeMesh(threeRoot,new THREE.DodecahedronGeometry(.035+(i%4)*.012,0),i%3?threeMaterials.wallA:threeMaterials.sand,x,.025,z,false,true);
    pebble.scale.set(1.7,.45,1);
  }
  // Soft horizon haze lights the play space without flattening the geometry.
  const haze=new THREE.Mesh(new THREE.SphereGeometry(65,24,12),new THREE.MeshBasicMaterial({color:sky,side:THREE.BackSide,transparent:true,opacity:.12,depthWrite:false}));
  haze.position.set(mode==='STORY'?50:12,8,mode==='STORY'?50:12);threeRoot.add(haze);
  if(mode==='STORY'){
    const target=storyWaypointForMission(level);
    threeMissionMarker=new THREE.Group();
    const beaconMat=new THREE.MeshBasicMaterial({color:'#f2d17b',transparent:true,opacity:.2,depthWrite:false});
    const ringMat=new THREE.MeshBasicMaterial({color:'#ffd77d',transparent:true,opacity:.92});
    const coreMat=new THREE.MeshBasicMaterial({color:'#fff0b6'});
    const beacon=new THREE.Mesh(new THREE.CylinderGeometry(.055,.11,4.4,10),beaconMat);beacon.position.y=2.2;threeMissionMarker.add(beacon);
    const ring=new THREE.Mesh(new THREE.TorusGeometry(.82,.065,8,36),ringMat);ring.rotation.x=Math.PI/2;ring.position.y=.16;threeMissionMarker.add(ring);
    const core=new THREE.Mesh(new THREE.OctahedronGeometry(.2,0),coreMat);core.position.y=4.55;threeMissionMarker.add(core);
    threeMissionMarker.position.set(target.x,.02,target.z);threeRoot.add(threeMissionMarker);

    storyRainCount=260;
    const rainPositions=new Float32Array(storyRainCount*6);
    for(let i=0;i<storyRainCount;i++){
      const k=i*6,x=player.x+(Math.random()-.5)*48,z=player.y+(Math.random()-.5)*48,y=6+Math.random()*20;
      rainPositions[k]=x;rainPositions[k+1]=y;rainPositions[k+2]=z;
      rainPositions[k+3]=x+.12;rainPositions[k+4]=y-.72;rainPositions[k+5]=z+.04;
    }
    storyRainGeometry=new THREE.BufferGeometry();
    storyRainGeometry.setAttribute('position',new THREE.BufferAttribute(rainPositions,3));
    const rainMaterial=new THREE.LineBasicMaterial({color:'#c8d9e5',transparent:true,opacity:.42,depthWrite:false});
    storyRainLines=new THREE.LineSegments(storyRainGeometry,rainMaterial);
    storyRainLines.frustumCulled=false;storyRainLines.visible=false;threeScene.add(storyRainLines);
    storyRainLastX=player.x;storyRainLastZ=player.y;

    // Collectible city intel: each pickup persists after collection and awards credits.
    const pickupSpots=[[31.5,31.5],[67.5,31.5],[91.5,55.5],[19.5,43.5],[43.5,67.5],[79.5,79.5],[7.5,7.5],[55.5,91.5],[31.5,91.5],[91.5,19.5]];
    const pickupMat=new THREE.MeshStandardMaterial({color:'#f5d47c',metalness:.72,roughness:.22,emissive:'#9c6827',emissiveIntensity:.7});
    const pickupCore=new THREE.MeshStandardMaterial({color:'#fff0b5',metalness:.28,roughness:.2,emissive:'#e6ac49',emissiveIntensity:.8});
    pickupSpots.forEach(([x,z],id)=>{
      if(storyCollectedIds.includes(id))return;
      const group=new THREE.Group();
      const ring=new THREE.Mesh(new THREE.TorusGeometry(.28,.065,8,20),pickupMat);ring.rotation.x=Math.PI/2;group.add(ring);
      const gem=new THREE.Mesh(new THREE.OctahedronGeometry(.16,0),pickupCore);gem.position.y=.12;group.add(gem);
      group.position.set(x,.72,z);threeRoot.add(group);storyPickups.push({id,x,z,group});
    });

    // Optional city time trial: approach the cyan start ring and press C.
    const raceRoute=[[55.5,55.5],[67.5,55.5],[79.5,55.5],[79.5,67.5],[79.5,79.5],[67.5,79.5],[55.5,79.5],[55.5,67.5]];
    raceRoute.forEach(([x,z],index)=>{
      const group=new THREE.Group();
      const mat=new THREE.MeshBasicMaterial({color:index===0?'#65d8e5':'#7cbdc8',transparent:true,opacity:.9});
      const ring=new THREE.Mesh(new THREE.TorusGeometry(.76,.055,8,32),mat);ring.rotation.x=Math.PI/2;ring.position.y=.13;group.add(ring);
      const marker=new THREE.Mesh(new THREE.CylinderGeometry(.035,.035,1.5,8),new THREE.MeshBasicMaterial({color:'#65d8e5',transparent:true,opacity:.18,depthWrite:false}));marker.position.y=.8;group.add(marker);
      group.position.set(x,.03,z);threeRoot.add(group);storyRaceCheckpoints.push({x,z,group});
    });
  }
  threeWorldMode=mode;
}

function updateThreeModels(){
  const T=window.THREE,seenEnemies=new Set();
  const cloudTime=performance.now()*.0001;
  threeClouds.forEach((cloud,i)=>{cloud.mesh.position.x=cloud.baseX+Math.sin(cloudTime+i)*.35;cloud.mesh.position.z+=cloud.speed*.001;if(cloud.mesh.position.z>42)cloud.mesh.position.z=-18;});
  enemies.forEach(e=>{
    seenEnemies.add(e);
    let model=threeEnemyModels.get(e);
    if(!model){
      model=e.pegasus?createThreePegasus():createThreeSoldier('',!!e.boss);
      threeEnemyModels.set(e,model);threeRoot.add(model);
    }
    const animTime=performance.now()*.001+(model.userData.animSeed||0);
    model.position.set(e.x,Math.sin(animTime*3)*.018,e.y);
    model.rotation.y=Math.atan2(player.x-e.x,player.y-e.y);
    model.rotation.z=Math.sin(animTime*2.1)*.012;
    if(e.pegasus){
      model.position.y=1.2+Math.sin(animTime*2.4)*.12;
      (model.userData.wings||[]).forEach(w=>{w.mesh.rotation.z=w.base+Math.sin(animTime*5)*.16*w.side;});
    }
    model.visible=true;
  });
  for(const [key,model] of threeEnemyModels){
    if(!seenEnemies.has(key)){threeRoot.remove(model);threeEnemyModels.delete(key)}
  }

  const visiblePlayers=[];
  if(mode==='5V5'&&onlineReady){
    Object.values(teamPlayers).forEach(p=>{
      if(p.id!==myPlayerId&&p.hp>0)visiblePlayers.push({key:'team-'+p.id,record:p,team:p.team});
    });
  }
  if(mode==='DUEL'&&onlineReady&&remotePlayer){
    visiblePlayers.push({key:'remote-player',record:remotePlayer,team:'BLUE'});
  }
  const seenPlayers=new Set();
  visiblePlayers.forEach(item=>{
    seenPlayers.add(item.key);
    let model=threePlayerModels.get(item.key);
    if(!model){model=createThreeSoldier(item.team,false);threePlayerModels.set(item.key,model);threeRoot.add(model)}
    const animTime=performance.now()*.001+(model.userData.animSeed||0);
    model.position.set(item.record.x,Math.sin(animTime*3)*.014,item.record.y);
    model.rotation.y=Math.atan2(player.x-item.record.x,player.y-item.record.y);
    model.rotation.z=Math.sin(animTime*2)*.009;
  });
  for(const [key,model] of threePlayerModels){
    if(!seenPlayers.has(key)){threeRoot.remove(model);threePlayerModels.delete(key)}
  }

  const seenBolts=new Set();
  enemyBolts.forEach(b=>{
    seenBolts.add(b);
    let mesh=threeBoltModels.get(b);
    if(!mesh){
      mesh=new THREE.Mesh(new THREE.SphereGeometry(.075,10,8),new THREE.MeshStandardMaterial({color:'#ffd48a',emissive:'#e69043',emissiveIntensity:1.4,roughness:.35}));
      threeBoltModels.set(b,mesh);threeRoot.add(mesh);
    }
    mesh.position.set(b.x,.9,b.y);
  });
  for(const [key,mesh] of threeBoltModels){
    if(!seenBolts.has(key)){threeRoot.remove(mesh);threeBoltModels.delete(key)}
  }
}

function createThreeViewModel(){
  if(!threeCamera)return;
  const T=window.THREE,g=new T.Group();
  const sleeveMat=new T.MeshStandardMaterial({color:'#4b5b4b',roughness:.98});
  const gloveMat=new T.MeshStandardMaterial({color:'#222d26',roughness:.95});
  const toolMat=new T.MeshStandardMaterial({color:'#1c2525',metalness:.5,roughness:.48});
  const trimMat=new T.MeshStandardMaterial({color:'#81918a',metalness:.55,roughness:.35});
  const energyMat=threeMaterials.glow;
  const arm=new T.Mesh(new T.CylinderGeometry(.12,.17,.62,10),sleeveMat);
  arm.rotation.z=-.45;arm.position.set(.38,-.48,-.72);g.add(arm);
  const glove=new T.Mesh(new T.SphereGeometry(.14,10,8),gloveMat);
  glove.position.set(.34,-.25,-1.0);g.add(glove);
  // Abstract, fictional field device; intentionally not a replica of a real firearm.
  const body=new T.Mesh(new T.BoxGeometry(.18,.15,.72),toolMat);
  body.position.set(.34,-.2,-1.13);body.rotation.x=-.06;g.add(body);
  const top=new T.Mesh(new T.BoxGeometry(.12,.055,.32),trimMat);
  top.position.set(.34,-.105,-1.08);g.add(top);
  const core=new T.Mesh(new T.BoxGeometry(.045,.035,.24),energyMat);
  core.position.set(.34,-.19,-1.12);g.add(core);
  const front=new T.Mesh(new T.CylinderGeometry(.045,.055,.12,10),trimMat);
  front.rotation.x=Math.PI/2;front.position.set(.34,-.2,-1.53);g.add(front);
  threeViewModel=g;
  g.userData.basePosition=g.position.clone();
  g.userData.baseRotation=g.rotation.clone();
  threeCamera.add(g);
}

function drawThreeHud(now){
  if(!threeHudCtx)return;
  const c=threeHudCtx;c.clearRect(0,0,900,520);
  c.save();c.fillStyle='rgba(5,12,13,.78)';c.fillRect(14,14,174,23);
  c.strokeStyle='rgba(208,218,200,.42)';c.strokeRect(14,14,174,23);
  c.fillStyle='#d9e5d9';c.font='bold 10px monospace';c.textAlign='left';
  c.fillText('STORY 3D ACTIVE · THIRD PERSON · BUILD 28',22,29);c.restore();
  if(mode==='STORY'){
    const target=storyWaypointForMission(level),distance=Math.round(Math.hypot(target.x-player.x,target.z-player.y)*10);
    const bearingTo=Math.atan2(target.z-player.y,target.x-player.x),turn=angleDiff(bearingTo,player.a);
    const direction=Math.abs(turn)<.3?'AHEAD':turn>0?'RIGHT':'LEFT';
    c.save();c.fillStyle='rgba(5,12,13,.78)';c.fillRect(14,43,250,28);c.strokeStyle='rgba(208,218,200,.35)';c.strokeRect(14,43,250,28);
    c.fillStyle='#f0d58c';c.font='bold 10px monospace';c.textAlign='left';c.fillText('GPS  '+distance+' M  ·  '+direction,23,61);
    c.fillStyle='#d7e1dc';c.fillText(getStoryClock(now)+'  /  '+storyWeatherLabel,181,61);c.restore();
    c.save();c.fillStyle='rgba(5,12,13,.74)';c.fillRect(14,75,250,22);c.fillStyle='#d8e7df';c.font='bold 9px monospace';c.textAlign='left';
    if(storyRaceActive)c.fillText('TIME TRIAL  '+storyRaceIndex+'/'+storyRaceCheckpoints.length+'  ·  '+((now-storyRaceStartedAt)/1000).toFixed(1)+'s',22,89);
    else c.fillText('CITY INTEL '+(10-storyCollectedIds.length)+'/10  ·  CYAN RING: PRESS C',22,89);
    c.restore();
  }
  if(!activeStoryVehicle){
    // Clean, understated reticle while exploring on foot.
    c.save();c.strokeStyle='rgba(236,241,226,.9)';c.lineWidth=1.5;
    c.beginPath();c.moveTo(443,260);c.lineTo(449,260);c.moveTo(451,260);c.lineTo(457,260);c.moveTo(450,253);c.lineTo(450,258);c.moveTo(450,262);c.lineTo(450,267);c.stroke();
    c.fillStyle='rgba(255,255,255,.82)';c.fillRect(449,259,2,2);
    c.restore();
  }else{
    const kmh=Math.round(Math.abs(activeStoryVehicle.speed)*3.6);
    c.save();c.fillStyle='rgba(5,12,13,.82)';c.fillRect(22,442,230,54);
    c.strokeStyle='rgba(208,218,200,.55)';c.strokeRect(22,442,230,54);
    c.fillStyle='#eee1bd';c.font='bold 20px monospace';c.textAlign='left';
    c.fillText(String(kmh).padStart(3,'0')+' KM/H',36,466);
    c.font='10px monospace';c.fillStyle='#d4dfd0';c.fillText('W/S ACELERAR / RÉ   A/D VIRAR   F SAIR',36,485);
    c.restore();
  }

  const bearing=(90-player.a*180/Math.PI+360)%360;
  const dirs=['N','NE','E','SE','S','SW','W','NW'];
  const deg=Math.round(bearing);
  c.fillStyle='rgba(6,12,13,.72)';c.fillRect(350,12,200,30);
  c.strokeStyle='rgba(208,218,200,.46)';c.strokeRect(350,12,200,30);
  c.fillStyle='#eee1bd';c.font='bold 11px monospace';c.textAlign='center';
  c.fillText(dirs[Math.round(bearing/45)%8]+'  /  '+String(deg).padStart(3,'0')+'°',450,31);

  const size=148,mx=900-size-19,my=19,cell=size/map[0].length;
  c.fillStyle='rgba(5,12,13,.84)';c.fillRect(mx-7,my-7,size+14,size+14);
  c.strokeStyle='rgba(204,214,192,.72)';c.lineWidth=1.5;c.strokeRect(mx-7,my-7,size+14,size+14);
  for(let y=0;y<map.length;y++)for(let x=0;x<map[y].length;x++){
    const t=map[y][x];
    c.fillStyle=t==='0'?((x+y)%2?'#59685e':'#6b7768'):t==='2'?'#657a7a':t==='3'?'#89765c':'#667464';
    c.fillRect(mx+x*cell,my+y*cell,cell+.25,cell+.25);
  }
  if(mode==='BATTLE ROYALE'){
    c.strokeStyle='#65d9e8';c.beginPath();c.arc(mx+brZoneCenter.x*cell,my+brZoneCenter.y*cell,brZoneRadius*cell,0,Math.PI*2);c.stroke();
    brLoot.forEach(item=>{c.fillStyle='#f0d36e';c.fillRect(mx+item.x*cell-2,my+item.y*cell-2,4,4)});
  }
  if(mode==='STORY'){
    const target=storyWaypointForMission(level),tx=mx+target.x*cell,ty=my+target.z*cell;
    c.strokeStyle='#ffdc82';c.lineWidth=1.5;c.beginPath();c.arc(tx,ty,5+Math.sin(performance.now()*.004)*1.4,0,Math.PI*2);c.stroke();
    c.fillStyle='#ffdc82';c.fillRect(tx-1.5,ty-1.5,3,3);
    storyPickups.forEach(item=>{c.fillStyle='#f4d47c';c.beginPath();c.arc(mx+item.x*cell,my+item.z*cell,2.1,0,Math.PI*2);c.fill();});
    const racePoint=storyRaceCheckpoints[storyRaceActive?storyRaceIndex:0];if(racePoint){c.strokeStyle='#65d8e5';c.lineWidth=1.4;c.beginPath();c.arc(mx+racePoint.x*cell,my+racePoint.z*cell,4.2,0,Math.PI*2);c.stroke();}
    storyTraffic.forEach(vehicle=>{c.fillStyle='#65c7dd';c.fillRect(mx+vehicle.group.position.x*cell-2,my+vehicle.group.position.z*cell-2,4,4);});
    storyPedestrians.forEach(person=>{c.fillStyle='#8bd39a';c.beginPath();c.arc(mx+person.group.position.x*cell,my+person.group.position.z*cell,1.8,0,Math.PI*2);c.fill();});
  }
  enemies.forEach(e=>{
    c.fillStyle=e.boss?'#ffb24c':'#f0645f';
    c.beginPath();c.arc(mx+e.x*cell,my+e.y*cell,e.boss?4.3:2.7,0,Math.PI*2);c.fill();
  });
  if(mode==='5V5')Object.values(teamPlayers).forEach(p=>{
    if(p.id===myPlayerId||p.hp<=0)return;
    c.fillStyle=p.team==='BLUE'?'#7bb9f0':'#eb7770';
    c.beginPath();c.arc(mx+p.x*cell,my+p.y*cell,2.8,0,Math.PI*2);c.fill();
  });
  c.fillStyle='#ffdd91';c.beginPath();c.arc(mx+player.x*cell,my+player.y*cell,3.2,0,Math.PI*2);c.fill();
  c.strokeStyle='#ffdd91';c.beginPath();c.moveTo(mx+player.x*cell,my+player.y*cell);c.lineTo(mx+(player.x+Math.cos(player.a)*1.4)*cell,my+(player.y+Math.sin(player.a)*1.4)*cell);c.stroke();
  c.textAlign='left';c.font='9px monospace';c.fillStyle='#e7e4d4';c.fillText('YOU',mx,my+size+17);c.fillStyle='#f0645f';c.fillText('HOSTILES',mx+33,my+size+17);
  c.restore();
}


function disableThreeRenderer(error) {
  console.warn('IRON FRONT is switching to the compatible game view:', error);
  if(mode==='STORY'&&error){
    const detail=String(error.message||error).slice(0,110);
    if($('message'))say('STORY 3D ERROR: '+detail+' — 3D RENDERER DISABLED.');
  }
  try { if (threeRenderer) threeRenderer.dispose(); } catch (e) {}
  if (threeWrapper && threeWrapper.parentNode) {
    threeWrapper.parentNode.insertBefore(canvas, threeWrapper);
    threeWrapper.remove();
  }
  canvas.classList.remove('three-input-surface');
  canvas.removeAttribute('style');
  threeRenderer = null;
  threeScene = null;
  threeCamera = null;
  threeRoot = null;
  threeWrapper = null;
  threeHudCanvas = null;
  threeHudCtx = null;
  threeEnemyModels.clear();
  threePlayerModels.clear();
  threeBoltModels.clear();
  threeInitAttempted = false;
  threeInitRetryAt = performance.now()+8000;
  if(error)threeInitError=String(error.message||error).slice(0,180);
}

function drawStory3DBootScreen(now){
  ctx.save();
  const gradient=ctx.createLinearGradient(0,0,0,520);
  gradient.addColorStop(0,'#0b151c');gradient.addColorStop(.58,'#18272b');gradient.addColorStop(1,'#080d10');
  ctx.fillStyle=gradient;ctx.fillRect(0,0,900,520);
  ctx.strokeStyle='rgba(177,194,176,.12)';ctx.lineWidth=1;
  for(let x=0;x<=900;x+=36){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,520);ctx.stroke()}
  for(let y=0;y<=520;y+=36){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(900,y);ctx.stroke()}
  ctx.textAlign='center';
  ctx.fillStyle='#d7bd7a';ctx.font='bold 13px monospace';ctx.fillText('IRON FRONT  /  STORY OPEN WORLD',450,170);
  ctx.fillStyle='#f0f1e8';ctx.font='bold 28px sans-serif';ctx.fillText('INITIALIZING 3D CITY',450,225);
  ctx.fillStyle='#aab8af';ctx.font='13px monospace';
  const message=threeInitError||'WAITING FOR THE 3D ENGINE';
  ctx.fillText(message.slice(0,92),450,265);
  ctx.fillStyle='#91a096';ctx.font='11px monospace';
  ctx.fillText('THE OLD ARENA VIEW IS DISABLED IN STORY MODE.',450,310);
  ctx.fillText('IF THIS MESSAGE REMAINS, THE WEBGL STARTUP IS FAILING.',450,332);
  const pulse=.35+.35*(.5+.5*Math.sin(now*.004));
  ctx.strokeStyle='rgba(213,184,113,'+pulse+')';ctx.lineWidth=2;
  ctx.beginPath();ctx.arc(450,380,14+Math.sin(now*.004)*2,0,Math.PI*2);ctx.stroke();
  ctx.restore();
}

function updateStoryDayNight(now){
  if(mode!=='STORY'||!threeSun||!threeScene)return;
  // One in-game day lasts eight real minutes.
  const phase=((now/480000)+.34)%1;
  const angle=phase*Math.PI*2;
  const elevation=Math.sin(angle);
  const daylight=Math.max(.08,Math.min(1,(elevation+.12)/.72));
  const sunHeight=Math.max(3,Math.sin(angle)*42);
  const sunSide=Math.cos(angle)*48;
  storyCurrentDaylight=daylight;
  threeSun.position.set(player.x-sunSide,sunHeight,player.y+24);
  threeSun.target.position.set(player.x,0,player.y);
  threeSun.target.updateMatrixWorld();
  threeSun.intensity=.18+daylight*2.6;
  threeSun.color.setRGB(1,.66+daylight*.28,.48+daylight*.48);
  if(threeHemiLight)threeHemiLight.intensity=.34+daylight*1.24;
  const skyDay=new THREE.Color('#82969d'),skyNight=new THREE.Color('#101b2b');
  const fogDay=new THREE.Color('#b7c1bd'),fogNight=new THREE.Color('#27313b');
  skyDay.lerp(skyNight,1-daylight);
  fogDay.lerp(fogNight,1-daylight);
  threeScene.background.copy(skyDay);
  if(threeScene.fog)threeScene.fog.color.copy(fogDay);
  const night=1-daylight;
  threeStreetLights.forEach(light=>{light.intensity=.025+night*1.05;light.distance=4.5+night*2.5;});
  threeSun.shadow.camera.updateProjectionMatrix();
}
function updateStoryWeather(now,dt){
  if(mode!=='STORY'||!threeScene)return;
  const states=[['CLEAR','CLEAR'],['CLOUDY','OVERCAST'],['RAIN','RAIN'],['FOG','FOG']];
  const index=Math.floor(now/150000)%states.length;
  storyWeather=states[index][0];storyWeatherLabel=states[index][1];
  const fog=threeScene.fog;
  if(fog){
    fog.near=storyWeather==='FOG'?12:storyWeather==='RAIN'?38:storyWeather==='CLOUDY'?72:115;
    fog.far=storyWeather==='FOG'?175:storyWeather==='RAIN'?255:storyWeather==='CLOUDY'?330:430;
  }
  if(storyRainLines){
    storyRainLines.visible=storyWeather==='RAIN';
    if(storyWeather==='RAIN'){
      const positions=storyRainGeometry.attributes.position.array;
      const shiftX=player.x-storyRainLastX,shiftZ=player.y-storyRainLastZ;
      storyRainLastX=player.x;storyRainLastZ=player.y;
      for(let i=0;i<storyRainCount;i++){
        const k=i*6;
        positions[k]+=shiftX;positions[k+2]+=shiftZ;
        positions[k+3]+=shiftX;positions[k+5]+=shiftZ;
        positions[k+1]-=dt*18;positions[k+4]-=dt*18;
        positions[k]+=dt*1.4;positions[k+3]+=dt*1.4;
        if(positions[k+1]<1){
          const x=player.x+(Math.random()-.5)*48,z=player.y+(Math.random()-.5)*48,y=13+Math.random()*17;
          positions[k]=x;positions[k+1]=y;positions[k+2]=z;
          positions[k+3]=x+.12;positions[k+4]=y-.72;positions[k+5]=z+.04;
        }
      }
      storyRainGeometry.attributes.position.needsUpdate=true;
    }else{
      storyRainLastX=player.x;storyRainLastZ=player.y;
    }
  }
}
function getStoryClock(now){
  const hours=Math.floor((((now/480000)+.34)%1)*24);
  return String(hours).padStart(2,'0')+':00';
}
function updateStoryMissionMarker(now){
  if(!threeMissionMarker||mode!=='STORY')return;
  const target=storyWaypointForMission(level);
  threeMissionMarker.position.set(target.x,.02,target.z);
  threeMissionMarker.rotation.y=now*.00055;
  const pulse=1+Math.sin(now*.003)*.1;
  if(threeMissionMarker.children[1])threeMissionMarker.children[1].scale.setScalar(pulse);
}
function startStoryRace(){
  if(!playing||paused||mode!=='STORY')return;
  if(storyRaceActive){say('TIME TRIAL ALREADY RUNNING · NEXT CHECKPOINT '+(storyRaceIndex+1)+'/'+storyRaceCheckpoints.length);return;}
  const startPoint=storyRaceCheckpoints[0];
  if(!startPoint||Math.hypot(player.x-startPoint.x,player.y-startPoint.z)>3.2){say('CITY TIME TRIAL START: FOLLOW THE CYAN RING ON THE MINIMAP');return;}
  storyRaceActive=true;storyRaceIndex=0;storyRaceStartedAt=performance.now();
  say('CITY TIME TRIAL STARTED · PASS THROUGH ALL 8 CHECKPOINTS');
}
function updateStoryActivities(now){
  if(mode!=='STORY')return;
  storyPickups=storyPickups.filter(item=>{
    item.group.rotation.y+=.035;
    item.group.position.y=.72+Math.sin(now*.003+item.id)*.12;
    if(Math.hypot(player.x-item.x,player.y-item.z)<1.15){
      coins+=25;storyCollectedIds.push(item.id);
      try{localStorage.setItem('ironfront-story-collectibles-v1',JSON.stringify(storyCollectedIds))}catch(e){}
      saveProgress();hud();say('CITY INTEL COLLECTED · +25 CREDITS');
      if(item.group.parent)item.group.parent.remove(item.group);
      return false;
    }
    return true;
  });
  storyRaceCheckpoints.forEach((point,index)=>{
    point.group.visible=!storyRaceActive?index===0:index===storyRaceIndex;
    point.group.rotation.y=now*.0007;
  });
  if(storyRaceActive){
    const point=storyRaceCheckpoints[storyRaceIndex];
    if(point&&Math.hypot(player.x-point.x,player.y-point.z)<1.7){
      storyRaceIndex++;
      if(storyRaceIndex>=storyRaceCheckpoints.length){
        const elapsed=performance.now()-storyRaceStartedAt;
        storyRaceActive=false;storyRaceIndex=0;coins+=300;
        if(!storyBestRace||elapsed<storyBestRace){storyBestRace=elapsed;try{localStorage.setItem('ironfront-story-best-race',String(elapsed))}catch(e){}}
        saveProgress();hud();say('CITY TIME TRIAL COMPLETE · +300 CREDITS · '+(elapsed/1000).toFixed(1)+'s');
      }else say('CHECKPOINT '+storyRaceIndex+'/'+storyRaceCheckpoints.length+' · KEEP GOING');
    }
  }
}
function renderThreeScene(now){
  if(!threeRenderer||!threeScene||!threeCamera)return false;
  if(threeWorldMode!==mode||!threeRoot)buildThreeWorld();
  updateStoryDayNight(now);
  updateStoryWeather(now,Math.min(.04,Math.max(0,(now-(window.__ifLastWeatherFrame||now))/1000)));
  window.__ifLastWeatherFrame=now;
  updateStoryMissionMarker(now);
  const moving=!!(keys.w||keys.a||keys.s||keys.d);
  const headBob=moving?Math.abs(Math.sin(now*.012))*.035:Math.sin(now*.0015)*.012;
  if(mode==='STORY'){
    if(!threeStoryAvatar){
      threeStoryAvatar=createThreeSoldier('BLUE',false);
      threeRoot.add(threeStoryAvatar);
    }
    threeStoryAvatar.visible=!activeStoryVehicle;
    threeStoryAvatar.position.set(player.x,headBob,player.y);
    threeStoryAvatar.rotation.y=Math.PI/2-player.a;
    threeStoryAvatar.rotation.z=moving?Math.sin(now*.009)*.025:Math.sin(now*.0017)*.006;
  }
  const follow=activeStoryVehicle?8.3:5.7;
  const cameraHeight=activeStoryVehicle?3.55:2.75;
  const shoulder=activeStoryVehicle?.32:.72;
  const rightX=Math.sin(player.a),rightZ=-Math.cos(player.a);
  // Pull the chase camera forward when a building or wall blocks the desired line.
  let safeFollow=follow;
  while(safeFollow>1.8){
    const testX=player.x-Math.cos(player.a)*safeFollow+rightX*shoulder;
    const testZ=player.y-Math.sin(player.a)*safeFollow+rightZ*shoulder;
    if(!blocked(player.x,player.y,testX,testZ))break;
    safeFollow=Math.max(1.8,safeFollow-.38);
  }
  threeCameraTarget.set(
    player.x-Math.cos(player.a)*safeFollow+rightX*shoulder,
    cameraHeight,
    player.y-Math.sin(player.a)*safeFollow+rightZ*shoulder
  );
  if(!threeCameraReady){threeCamera.position.copy(threeCameraTarget);threeCameraReady=true;}
  else threeCamera.position.lerp(threeCameraTarget,activeStoryVehicle?.16:.2);
  threeCamera.lookAt(
    player.x+Math.cos(player.a)*(activeStoryVehicle?1.05:.45),
    activeStoryVehicle?1.25:1.18,
    player.y+Math.sin(player.a)*(activeStoryVehicle?1.05:.45)
  );
  // Keep the high-quality shadow frustum centered on the moving player,
  // so nearby buildings and street props remain grounded across the large map.
  if(threeSun){threeSun.target.position.set(player.x,0,player.y);threeSun.target.updateMatrixWorld();threeSun.shadow.camera.updateProjectionMatrix();}
  if(threeViewModel){
    threeViewModel.visible=false;
    if(!activeStoryVehicle){
      const sway=Math.sin(now*.006)*.008;
      threeViewModel.position.set(Math.sin(now*.003)*.009,Math.sin(footstepPhase)*.012,sway);
      threeViewModel.rotation.set(Math.sin(now*.004)*.008,0,Math.sin(now*.003)*.012);
    }
  }
  updateThreeModels();
  threeRenderer.render(threeScene,threeCamera);
  drawThreeHud(now);
  return true;
}

function drawRealismPass(now,horizon){
  // Subtle environmental depth: airborne dust, low ground haze and directional light.
  const desert=mode==='ADVANCE',forest=mode==='SURVIVAL';
  ctx.save();
  ctx.globalCompositeOperation='screen';
  const lightX=forest?155:desert?730:610;
  const beam=ctx.createLinearGradient(lightX-170,0,lightX+210,horizon+80);
  beam.addColorStop(0,'rgba(255,238,198,0)');
  beam.addColorStop(.48,desert?'rgba(255,220,165,.035)':'rgba(225,235,211,.025)');
  beam.addColorStop(1,'rgba(255,238,198,0)');
  ctx.fillStyle=beam;
  ctx.beginPath();ctx.moveTo(lightX-170,0);ctx.lineTo(lightX+210,0);ctx.lineTo(lightX+90,horizon+30);ctx.lineTo(lightX-65,horizon+30);ctx.closePath();ctx.fill();
  ctx.globalCompositeOperation='source-over';

  const haze=ctx.createLinearGradient(0,horizon-8,0,Math.min(520,horizon+105));
  haze.addColorStop(0,'rgba(202,211,190,0)');
  haze.addColorStop(.32,forest?'rgba(179,202,169,.045)':desert?'rgba(224,202,162,.075)':'rgba(191,207,194,.055)');
  haze.addColorStop(1,'rgba(130,150,132,0)');
  ctx.fillStyle=haze;ctx.fillRect(0,horizon-8,900,112);

  // Fine airborne particles move slowly and stay low-contrast so targets remain clear.
  for(let i=0;i<42;i++){
    const seed=i*73.17+11;
    const speed=.006+(i%6)*.002;
    const x=(seed*19+now*speed)%930-15;
    const y=horizon+18+((seed*31)%230)+Math.sin(now*.0007+seed)*3;
    const depthFade=Math.max(.12,1-(y-horizon)/330);
    const alpha=(.025+(i%4)*.009)*depthFade;
    ctx.fillStyle=desert?'rgba(229,205,161,'+alpha+')':forest?'rgba(196,219,177,'+alpha+')':'rgba(218,226,211,'+alpha+')';
    ctx.beginPath();ctx.ellipse(x,y,1+(i%3)*.45,.65,0,0,Math.PI*2);ctx.fill();
  }

  // Restrained color grade unifies sky, ground and distant structures.
  ctx.fillStyle=desert?'rgba(153,112,67,.025)':forest?'rgba(49,88,58,.022)':'rgba(49,69,61,.022)';
  ctx.fillRect(0,0,900,520);
  ctx.restore();
}

function drawFieldFinish(now,horizon){
  ctx.save();
  const lower=ctx.createLinearGradient(0,horizon+20,0,520);
  lower.addColorStop(0,'rgba(8,13,11,0)');
  lower.addColorStop(.7,'rgba(8,12,10,.07)');
  lower.addColorStop(1,'rgba(5,9,8,.18)');
  ctx.fillStyle=lower;ctx.fillRect(0,horizon,900,520-horizon);
  // Sparse fine grain gives flat color surfaces a photographic finish without heavy filters.
  for(let i=0;i<105;i++){
    const x=(i*193+Math.floor(now*.006)%193)%900;
    const y=(i*97+Math.floor(now*.004)%97)%520;
    const alpha=.018+.018*(.5+.5*Math.sin(i*7.17+now*.001));
    ctx.fillStyle='rgba(225,226,207,'+alpha+')';ctx.fillRect(x,y,1,1);
  }
  ctx.restore();
}

const filmGrainCanvas=document.createElement('canvas');
filmGrainCanvas.width=filmGrainCanvas.height=128;
const filmGrainCtx=filmGrainCanvas.getContext('2d');
const filmGrainImage=filmGrainCtx.createImageData(128,128);
let filmSeed=0x51f15e;
for(let i=0;i<filmGrainImage.data.length;i+=4){
  filmSeed=(filmSeed*1664525+1013904223)>>>0;
  const value=92+((filmSeed>>>24)%76);
  filmGrainImage.data[i]=value;
  filmGrainImage.data[i+1]=value+((filmSeed>>>20)&3);
  filmGrainImage.data[i+2]=value-((filmSeed>>>18)&3);
  filmGrainImage.data[i+3]=255;
}
filmGrainCtx.putImageData(filmGrainImage,0,0);
const filmGrainPattern=ctx.createPattern(filmGrainCanvas,'repeat');

function drawPhotographicFinish(now,horizon){
  ctx.save();
  // A restrained horizon bloom ties distant geometry into the sky.
  const keyLightX=mode==='SURVIVAL'?170:mode==='ADVANCE'?700:620;
  const horizonBloom=ctx.createRadialGradient(keyLightX,horizon-35,4,keyLightX,horizon-35,245);
  horizonBloom.addColorStop(0,'rgba(224,220,191,.065)');
  horizonBloom.addColorStop(.45,'rgba(194,204,185,.025)');
  horizonBloom.addColorStop(1,'rgba(160,178,166,0)');
  ctx.fillStyle=horizonBloom;ctx.fillRect(0,Math.max(0,horizon-210),900,260);

  // Fine sensor grain breaks up clean vector edges without obscuring targets or HUD.
  if(filmGrainPattern){
    ctx.save();
    ctx.globalCompositeOperation='soft-light';
    ctx.globalAlpha=.105;
    ctx.translate(-((now*.013)%128),-((now*.009)%128));
    ctx.fillStyle=filmGrainPattern;
    ctx.fillRect(0,0,1028,648);
    ctx.restore();
  }

  // Gentle edge fall-off simulates a real lens; keep the centre clear for aiming.
  const lens=ctx.createRadialGradient(450,250,185,450,250,590);
  lens.addColorStop(0,'rgba(1,5,4,0)');
  lens.addColorStop(.72,'rgba(2,6,5,.035)');
  lens.addColorStop(1,'rgba(2,6,5,.19)');
  ctx.fillStyle=lens;ctx.fillRect(0,0,900,520);
  ctx.restore();
}

function render(){
  const now=performance.now();
  if(initThreeRenderer()){
    try{
      if(renderThreeScene(now))return;
      throw new Error('The 3D view did not render.');
    }catch(error){
      disableThreeRenderer(error);
    }
  }
  if(mode==='STORY'){
    drawStory3DBootScreen(now);
    return;
  }
  const horizon=260+Math.sin(footstepPhase)*1.7-cameraKick*5;
  const sky=ctx.createLinearGradient(0,0,0,horizon);
  sky.addColorStop(0,currentTheme.sky[0]);sky.addColorStop(.62,currentTheme.sky[1]);sky.addColorStop(1,currentTheme.sky[2]);
  ctx.fillStyle=sky;ctx.fillRect(0,0,900,horizon+2);
  // Distant atmospheric haze and ground
  const haze=ctx.createLinearGradient(0,horizon-15,0,horizon+50);
  haze.addColorStop(0,currentTheme.haze);haze.addColorStop(1,'#59665300');
  ctx.fillStyle=haze;ctx.fillRect(0,horizon-15,900,70);
  // Soft light bloom and distance haze make the map feel less flat.
  drawAtmosphere(now,horizon);
  drawSkyDetails(now,horizon);
  // A different skyline silhouette for each operation zone
  ctx.globalAlpha=.55;ctx.fillStyle=currentTheme.skyline;
  if(mode==='ADVANCE'){
    ctx.beginPath();ctx.moveTo(0,horizon);ctx.lineTo(0,horizon-25);ctx.quadraticCurveTo(120,horizon-68,250,horizon-26);ctx.quadraticCurveTo(385,horizon-88,520,horizon-30);ctx.quadraticCurveTo(700,horizon-72,900,horizon-23);ctx.lineTo(900,horizon);ctx.closePath();ctx.fill();
    ctx.fillStyle='#b59a70';ctx.globalAlpha=.35;
    for(let i=0;i<8;i++){const x=i*128-20;ctx.beginPath();ctx.moveTo(x,horizon);ctx.lineTo(x+70,horizon-18-(i%3)*12);ctx.lineTo(x+135,horizon);ctx.fill()}
  }else if(mode==='SURVIVAL'){
    for(let i=0;i<23;i++){const x=i*43-12,ht=25+(i*29%48);ctx.fillStyle=i%2?'#294332':'#20392c';ctx.beginPath();ctx.moveTo(x-20,horizon);ctx.lineTo(x,horizon-ht);ctx.lineTo(x+23,horizon);ctx.closePath();ctx.fill();ctx.fillRect(x-3,horizon-ht*.3,6,ht*.3)}
  }else if(mode==='DEFENSE'){
    ctx.fillRect(0,horizon-17,900,17);
    for(let i=0;i<6;i++){const x=35+i*160;ctx.fillRect(x,horizon-63,18,63);ctx.fillRect(x-10,horizon-66,38,8);ctx.fillStyle='#172a27';ctx.fillRect(x+4,horizon-52,10,9);ctx.fillStyle=currentTheme.skyline}
    ctx.fillStyle='#1a2d29';ctx.fillRect(340,horizon-42,220,42);
  }else if(mode==='BATTLE ROYALE'){
    const roofs=[[18,50],[95,83],[186,40],[280,66],[384,94],[505,52],[618,77],[740,47],[835,85]];
    roofs.forEach((r,i)=>{ctx.fillRect(r[0],horizon-r[1],48+(i%3)*13,r[1]);ctx.fillStyle='#182a2d';ctx.fillRect(r[0]+8,horizon-r[1]+14,9,12);ctx.fillRect(r[0]+27,horizon-r[1]+14,9,12);ctx.fillStyle=currentTheme.skyline});
  }else if(mode==='STORY'){
    // Layered urban skyline: distant apartment blocks, office towers and rooftop silhouettes.
    ctx.globalAlpha=.22;ctx.fillStyle='#172b32';
    for(let i=0;i<15;i++){
      const x=i*68-24,w=42+(i*17%35),h=24+(i*29%54);
      ctx.fillRect(x,horizon-h,w,h);
    }
    ctx.globalAlpha=.68;ctx.fillStyle='#26383d';
    const towers=[[8,74,72],[94,52,62],[180,91,96],[292,60,78],[382,112,105],[510,70,83],[618,98,92],[748,56,73],[838,86,88]];
    towers.forEach(([x,w,h],i)=>{
      ctx.fillRect(x,horizon-h,w,h);
      ctx.fillStyle='#1b2d32';ctx.fillRect(x+5,horizon-h+8,w-10,h-8);
      // Repeating dim windows, with a few warm interior lights.
      for(let yy=horizon-h+13;yy<horizon-8;yy+=13){
        for(let xx=x+9;xx<x+w-5;xx+=12){
          ctx.fillStyle=((xx+yy+i*7)%5===0)?'rgba(220,190,125,.52)':'rgba(142,174,174,.22)';
          ctx.fillRect(xx,yy,4,6);
        }
      }
      ctx.fillStyle='#26383d';
      if(i%3===0){ctx.fillRect(x+w*.48,horizon-h-12,2,12);ctx.fillRect(x+w*.34,horizon-h-5,w*.32,3)}
    });
    // Low rooftops and antennas create a more believable street horizon.
    ctx.fillStyle='#182a30';ctx.globalAlpha=.8;
    for(let i=0;i<12;i++){
      const x=i*79+18,h=10+(i*11%22);
      ctx.fillRect(x,horizon-h,42,h);
      if(i%2===0){ctx.fillRect(x+20,horizon-h-13,2,13);ctx.fillRect(x+13,horizon-h-9,16,2)}
    }
  }else{
    ctx.beginPath();ctx.moveTo(0,horizon-7);ctx.lineTo(0,horizon-39);ctx.lineTo(48,horizon-39);ctx.lineTo(48,horizon-54);ctx.lineTo(112,horizon-54);ctx.lineTo(112,horizon-22);ctx.lineTo(168,horizon-22);ctx.lineTo(168,horizon-66);ctx.lineTo(258,horizon-66);ctx.lineTo(258,horizon-25);ctx.lineTo(324,horizon-25);ctx.lineTo(324,horizon-43);ctx.lineTo(388,horizon-43);ctx.lineTo(388,horizon-12);ctx.lineTo(900,horizon-12);ctx.closePath();ctx.fill();
    ctx.fillStyle='#172b2c';ctx.globalAlpha=.34;
    for(let i=0;i<18;i++){const x=i*57+12,ht=14+(i*17%33);ctx.fillRect(x,horizon-ht,5,ht);ctx.beginPath();ctx.arc(x+2,horizon-ht,11,Math.PI,Math.PI*2);ctx.fill()}
  }
  ctx.globalAlpha=1;
  // Higher-resolution ground sampling softens the old chunky floor pattern.
  // Perspective rays are precomputed per column to keep the extra detail inexpensive.
  const floorRays=[];
  for(let x=0;x<900;x+=3){
    const angle=player.a+(x/900-.5)*1.25;
    floorRays.push({x,ca:Math.cos(angle),sa:Math.sin(angle)});
  }
  for(let y=Math.ceil(horizon+3);y<520;y+=2){
    const dist=Math.min(22,390*.58/(y-horizon));
    const shade=Math.max(.34,1-dist*.033);
    for(const ray of floorRays){
      const wx=player.x+ray.ca*dist,wy=player.y+ray.sa*dist;
      const road=currentTheme.roadAxis==='none'?false:currentTheme.roadAxis==='horizontal'?Math.abs(wy-11.5)<1.35:(Math.abs(wy-11.5)<1.2||Math.abs(wx-11.5)<1.2);
      const grass=((Math.floor(wx*1.7)+Math.floor(wy*1.3)*3)%13===0)&&!road;
      let base=road?currentTheme.road:grass?currentTheme.grass:currentTheme.ground;
      const fx=wx-Math.floor(wx),fy=wy-Math.floor(wy);
      const seam=!road&&(fx<.035||fy<.035);
      const noise=Math.abs(Math.sin(Math.floor(wx*23.7)*127.1+Math.floor(wy*19.3)*311.7)*43758.5453)%1;
      const aggregate=(noise-.5)*4;
      const wornPatch=road&&noise>.92?-7.5:0;
      const grit=(noise-.35)*18+(Math.floor(wx*13+wy*31)%7)*1.1+aggregate*2.4+wornPatch;
      const variation=seam?.65:1;
      const r=Math.max(0,Math.min(255,(base[0]+grit)*shade*variation));
      const g=Math.max(0,Math.min(255,(base[1]+grit)*shade*variation));
      const b=Math.max(0,Math.min(255,(base[2]+grit)*shade*variation));
      ctx.fillStyle='rgb('+Math.floor(r)+','+Math.floor(g)+','+Math.floor(b)+')';
      ctx.fillRect(ray.x,y,3,2);
      if(dist<8&&noise>.965){ctx.fillStyle='rgba(25,29,23,'+(1-dist*.085)+')';ctx.fillRect(ray.x+1,y,1,1)}
      // Broken, weathered lane paint rather than uninterrupted arcade stripes.
      const laneCenter=currentTheme.roadAxis==='none'?99:currentTheme.roadAxis==='horizontal'?Math.abs(wy-11.5):Math.min(Math.abs(wy-11.5),Math.abs(wx-11.5));
      if(road&&laneCenter<.045&&Math.abs((wx%3)-1.5)<.65&&dist<13&&noise>.18){
        ctx.fillStyle=mode==='ADVANCE'?'#d4bc82':'#d8c77d';
        ctx.globalAlpha=Math.max(.12,.58-dist*.032)*(noise>.72?.48:1);
        ctx.fillRect(ray.x,y,3,2);ctx.globalAlpha=1;
      }
    }
  }
  // Ray-cast walls with material-specific surface details
  const depth=new Float32Array(900);
  for(let x=0;x<900;x+=1){
    const ray=player.a+(x/900-.5)*1.25,hit=rayInfo(ray),corrected=Math.max(.08,hit.d);
    const faceShade=hit.side===1?.84:1;
    const h=Math.min(520,390/corrected),top=horizon-h/2,light=Math.max(24,172-corrected*12)*faceShade;
    const palette=mode==='STORY'?(hit.material==='2'?[112,126,128]:hit.material==='3'?[126,111,91]:[132,137,129]):(hit.material==='2'?[105,119,119]:hit.material==='3'?[133,119,91]:[119,132,112]);
    const grad=ctx.createLinearGradient(0,top,0,top+h);
    grad.addColorStop(0,'rgb('+Math.floor(palette[0]*.62)+','+Math.floor(palette[1]*.66)+','+Math.floor(palette[2]*.61)+')');
    grad.addColorStop(.16,'rgb('+Math.floor(palette[0]*light/130)+','+Math.floor(palette[1]*light/130)+','+Math.floor(palette[2]*light/130)+')');
    grad.addColorStop(.82,'rgb('+Math.floor(palette[0]*.48)+','+Math.floor(palette[1]*.49)+','+Math.floor(palette[2]*.44)+')');
    grad.addColorStop(1,'rgb('+Math.floor(palette[0]*.28)+','+Math.floor(palette[1]*.3)+','+Math.floor(palette[2]*.28)+')');
    ctx.fillStyle=grad;ctx.fillRect(x,top,3,h);
    // Different surfaces: poured concrete, corrugated metal and old brick
    if(hit.material==='2'){
      ctx.fillStyle='#172526';ctx.globalAlpha=.34;
      const rib=(Math.floor(hit.u*12)%3===0);if(rib)ctx.fillRect(x,top,1,h);
      ctx.globalAlpha=1;
      ctx.fillStyle='#d5d9bd';ctx.globalAlpha=.18;ctx.fillRect(x,top+h*.22,3,2);ctx.globalAlpha=1;
    }else if(hit.material==='3'){
      ctx.fillStyle='#242a22';ctx.globalAlpha=.35;
      const courses=[.22,.45,.68,.9];courses.forEach(v=>ctx.fillRect(x,top+h*v,3,Math.max(1,h*.008)));
      if(Math.floor(hit.u*8)%2===0)ctx.fillRect(x,top+h*.22,1,Math.max(1,h*.22));
      ctx.globalAlpha=1;
    }else{
      ctx.fillStyle='#18221b';ctx.globalAlpha=.25;ctx.fillRect(x,top+h*.32,3,Math.max(1,h*.012));ctx.fillRect(x,top+h*.72,3,Math.max(1,h*.012));ctx.globalAlpha=1;
    }
    // Story buildings get inset window bays and concrete expansion joints instead of container ribs.
    if(mode==='STORY'&&h>48){
      const facade=Math.floor(hit.u*6);
      const windowBand=Math.floor((hit.u*6)%1*1); // stable facade segmentation
      const windowRow=Math.floor((top+h*.24)/Math.max(10,h*.16));
      const windowPhase=(hit.u*6)%1;
      if(windowPhase>.19&&windowPhase<.78&&((Math.floor(hit.u*6)+Math.floor(h/55))%2===0)){
        const wy=top+h*.25;
        const wh=Math.max(3,h*.16);
        ctx.fillStyle='rgba(16,29,32,.72)';ctx.fillRect(x,wy,2,wh);
        ctx.fillStyle='rgba(176,195,190,.22)';ctx.fillRect(x,wy,1,Math.max(1,wh*.12));
        ctx.fillStyle='rgba(12,19,18,.38)';ctx.fillRect(x,wy+wh,2,Math.max(1,h*.018));
      }
      if(facade%3===0){ctx.fillStyle='rgba(226,224,205,.13)';ctx.fillRect(x,top+h*.08,1,h*.82)}
    }
    // Material-anchored surface detail: panel seams, fasteners, wear and fine grain.
    const wallNoise=Math.abs(Math.sin(Math.floor(hit.u*83)*127.1+Math.floor(hit.x*17+hit.y*29)*311.7)*43758.5453)%1;
    // Rain run-off, soot and fine mineral streaks make the wall surfaces less uniform.
    const runoff=Math.abs(Math.sin(hit.u*47.3+Math.floor((hit.side?hit.x:hit.y)*5.1)*12.9898));
    if(runoff>.94&&h>34){
      const stainY=.18+(.58*runoff);
      ctx.fillStyle='rgba(7,12,10,.16)';
      ctx.fillRect(x,top+h*stainY,1,Math.max(2,h*(.035+(runoff-.94)*.75)));
      if(runoff>.978){ctx.fillStyle='rgba(196,201,181,.10)';ctx.fillRect(x+1,top+h*stainY,1,Math.max(1,h*.025))}
    }
    if(hit.material==='2'){
      const seam=Math.abs((hit.u*4)-Math.round(hit.u*4));
      if(seam<.018){ctx.fillStyle='rgba(7,14,16,.42)';ctx.fillRect(x,top,2,h);ctx.fillStyle='rgba(205,215,202,.14)';ctx.fillRect(x+1,top,1,h)}
      if(wallNoise>.72){ctx.fillStyle='rgba(8,15,16,.24)';ctx.fillRect(x,top+h*(.12+wallNoise*.62),1,Math.max(2,h*.035))}
      if(wallNoise>.965&&h>40){ctx.fillStyle='rgba(220,225,207,.48)';ctx.fillRect(x,top+h*.18,2,2);ctx.fillRect(x,top+h*.81,2,2)}
    }else if(hit.material==='3'){
      const course=Math.floor(hit.u*11)%4;
      if(course===0){ctx.fillStyle='rgba(13,17,14,.34)';ctx.fillRect(x,top+h*.24,2,Math.max(1,h*.012));ctx.fillRect(x,top+h*.72,2,Math.max(1,h*.012))}
      if(wallNoise>.62){ctx.fillStyle='rgba(26,27,21,.22)';ctx.fillRect(x,top+h*(.16+wallNoise*.65),1,Math.max(2,h*.045))}
    }else if(wallNoise>.55){
      ctx.fillStyle='rgba(19,24,19,'+(0.08+wallNoise*.12)+')';
      ctx.fillRect(x,top+h*(.12+wallNoise*.7),1,Math.max(2,h*.018));
    }
    // Dark contact shading at the top and base of each visible wall face.
    ctx.fillStyle='rgba(4,8,7,.16)';ctx.fillRect(x,top,2,Math.max(1,h*.025));ctx.fillRect(x,top+h-Math.max(1,h*.035),2,Math.max(1,h*.035));
    if(hit.u<.035||hit.u>.965){ctx.fillStyle='#101913';ctx.globalAlpha=.32;ctx.fillRect(x,top,2,h);ctx.globalAlpha=1}
    if(corrected<7){ctx.fillStyle='#e0dfbd';ctx.globalAlpha=.10;ctx.fillRect(x,top,1,h);ctx.globalAlpha=1}
    depth[x]=corrected;
  }
  // World props: crates, barrels, street lamps, shrubs and road barriers
  [...scenery].sort((a,b)=>Math.hypot(b.x-player.x,b.y-player.y)-Math.hypot(a.x-player.x,a.y-player.y)).forEach(p=>{
    const dx=p.x-player.x,dy=p.y-player.y,d=Math.hypot(dx,dy);
    let ang=Math.atan2(dy,dx)-player.a;ang=Math.atan2(Math.sin(ang),Math.cos(ang));
    if(Math.abs(ang)>.67||d<.35)return;
    const sx=450+ang/1.25*900,ix=Math.max(0,Math.min(899,Math.floor(sx)));
    if(sx<0||sx>=900||d>depth[ix]||blocked(player.x,player.y,p.x,p.y))return;
    const scale=Math.min(150,270/d),base=horizon+195/d;
    ctx.save();
    // Props fade gently into atmospheric perspective with the same depth response as soldiers.
    ctx.globalAlpha=Math.max(.48,1-Math.max(0,d-5)*.022);
    if(p.type==='crate'){
      const w=scale*.56,h=scale*.58,x=sx-w/2,y=base-h;
      ctx.fillStyle='#263b2c';ctx.fillRect(x+5,y+5,w,h);
      ctx.fillStyle='#8b7652';ctx.fillRect(x,y,w*.82,h);
      ctx.fillStyle='#b19a6a';ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+w*.18,y-7);ctx.lineTo(x+w,y-7);ctx.lineTo(x+w*.82,y);ctx.closePath();ctx.fill();
      ctx.fillStyle='#5e5039';ctx.beginPath();ctx.moveTo(x+w*.82,y);ctx.lineTo(x+w,y-7);ctx.lineTo(x+w,y+h-7);ctx.lineTo(x+w*.82,y+h);ctx.closePath();ctx.fill();
      ctx.strokeStyle='#594a34';ctx.lineWidth=Math.max(1,scale*.018);
      for(let k=1;k<4;k++){ctx.beginPath();ctx.moveTo(x+2,y+h*k/4);ctx.lineTo(x+w*.8,y+h*k/4);ctx.stroke()}
      ctx.fillStyle='#d5c18b';ctx.fillRect(x+w*.12,y+h*.12,w*.08,h*.76);
    }else if(p.type==='barrel'){
      const w=scale*.32,h=scale*.62,x=sx-w/2,y=base-h;
      ctx.fillStyle='#17221c';ctx.beginPath();ctx.ellipse(sx,base,w*.55,h*.09,0,0,Math.PI*2);ctx.fill();
      const g=ctx.createLinearGradient(x,y,x+w,y);g.addColorStop(0,'#273f3b');g.addColorStop(.35,'#668078');g.addColorStop(.68,'#344a43');g.addColorStop(1,'#15251f');
      ctx.fillStyle=g;ctx.fillRect(x,y,w,h);
      ctx.strokeStyle='#a0a99a';ctx.lineWidth=Math.max(1,scale*.018);
      [0.22,.76].forEach(v=>{ctx.beginPath();ctx.ellipse(sx,y+h*v,w*.5,h*.045,0,0,Math.PI*2);ctx.stroke()});
      ctx.fillStyle='#17231d';ctx.beginPath();ctx.ellipse(sx,y,w*.5,h*.09,0,0,Math.PI*2);ctx.fill();
      ctx.strokeStyle='#91a18f';ctx.lineWidth=1;ctx.beginPath();ctx.ellipse(sx,y,w*.38,h*.055,0,0,Math.PI*2);ctx.stroke();
    }else if(p.type==='lamp'){
      const h=scale*1.85,x=sx,y=base;
      ctx.strokeStyle='#17201c';ctx.lineWidth=Math.max(2,scale*.055);ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x,y-h);ctx.stroke();
      ctx.strokeStyle='#748174';ctx.lineWidth=Math.max(1,scale*.018);ctx.beginPath();ctx.moveTo(x-2,y);ctx.lineTo(x-2,y-h);ctx.stroke();
      ctx.fillStyle='#202c25';ctx.fillRect(x-scale*.17,y-h,scale*.36,scale*.1);
      ctx.fillStyle='#e0d3a0';ctx.globalAlpha=.75;ctx.fillRect(x-scale*.12,y-h+2,scale*.25,scale*.045);ctx.globalAlpha=1;
      ctx.fillStyle='#d5ca9d22';ctx.beginPath();ctx.arc(x,y-h,scale*.34,0,Math.PI*2);ctx.fill();
    }else if(p.type==='tree'||p.type==='bush'){
      const h=scale*(p.type==='tree'?1.3:.6),r=scale*(p.type==='tree'?.3:.34),y=base-h;
      ctx.fillStyle='#10170f66';ctx.beginPath();ctx.ellipse(sx,base,r*1.2,Math.max(2,scale*.07),0,0,Math.PI*2);ctx.fill();
      if(p.type==='tree'){ctx.fillStyle='#554937';ctx.fillRect(sx-scale*.07,y+h*.45,scale*.14,h*.55)}
      const greens=p.type==='tree'?['#263d2b','#3d5936','#587347']:['#344b2d','#53683b','#65794a'];
      [[-0.18,.35],[.12,.22],[0,.48],[.22,.47]].forEach((o,i)=>{ctx.fillStyle=greens[i%greens.length];ctx.beginPath();ctx.arc(sx+o[0]*scale,y+o[1]*h,r*(i===2?1.05:.8),0,Math.PI*2);ctx.fill()});
      ctx.fillStyle='#9db27b33';ctx.beginPath();ctx.arc(sx-r*.25,y+h*.28,r*.38,0,Math.PI*2);ctx.fill();
    }else if(p.type==='rock'){
      const w=scale*.68,h=scale*.38,x=sx-w/2,y=base-h;
      ctx.fillStyle='#252d25';ctx.beginPath();ctx.ellipse(sx,base,w*.7,h*.2,0,0,Math.PI*2);ctx.fill();
      ctx.fillStyle='#555d4e';ctx.beginPath();ctx.moveTo(x+w*.08,base);ctx.lineTo(x+w*.17,y+h*.42);ctx.lineTo(x+w*.43,y);ctx.lineTo(x+w*.72,y+h*.18);ctx.lineTo(x+w*.96,base);ctx.closePath();ctx.fill();
      ctx.fillStyle='#8d927a';ctx.beginPath();ctx.moveTo(x+w*.17,y+h*.42);ctx.lineTo(x+w*.43,y);ctx.lineTo(x+w*.55,y+h*.42);ctx.closePath();ctx.fill();
    }else if(p.type==='cactus'){
      const h=scale*.92,w=scale*.34,x=sx-w/2,y=base-h;
      ctx.strokeStyle='#476b43';ctx.lineWidth=Math.max(4,scale*.12);ctx.lineCap='round';ctx.beginPath();ctx.moveTo(sx,base);ctx.lineTo(sx,y);ctx.moveTo(sx,y+h*.5);ctx.lineTo(sx-w*.55,y+h*.5);ctx.lineTo(sx-w*.55,y+h*.28);ctx.moveTo(sx,y+h*.65);ctx.lineTo(sx+w*.55,y+h*.65);ctx.lineTo(sx+w*.55,y+h*.42);ctx.stroke();
      ctx.strokeStyle='#a4b17a';ctx.lineWidth=1.2;ctx.beginPath();ctx.moveTo(sx-2,y+5);ctx.lineTo(sx-2,base-4);ctx.stroke();
    }else if(p.type==='sandbag'){
      const w=scale*.88,h=scale*.42,x=sx-w/2,y=base-h;
      ctx.fillStyle='#192019';ctx.beginPath();ctx.ellipse(sx,base,w*.62,scale*.08,0,0,Math.PI*2);ctx.fill();
      for(let row=0;row<3;row++)for(let col=0;col<3;col++){
        const bw=w*.34,bh=h*.28,bx=x+col*bw+(row%2?bw*.25:0),by=y+(2-row)*bh;
        ctx.fillStyle=['#9b906b','#b2a47b','#817a5c'][(row+col)%3];
        ctx.beginPath();ctx.ellipse(bx+bw*.5,by+bh*.5,bw*.52,bh*.55,0,0,Math.PI*2);ctx.fill();
        ctx.strokeStyle='#5d5b43';ctx.lineWidth=1;ctx.stroke();
      }
    }else if(p.type==='stump'){
      const h=scale*.42,w=scale*.4,x=sx-w/2,y=base-h;
      ctx.fillStyle='#574632';ctx.fillRect(x,y,w,h);
      ctx.fillStyle='#9d8960';ctx.beginPath();ctx.ellipse(sx,y,w*.52,h*.19,0,0,Math.PI*2);ctx.fill();
      ctx.strokeStyle='#645137';ctx.lineWidth=1.5;ctx.beginPath();ctx.ellipse(sx,y,w*.27,h*.08,0,0,Math.PI*2);ctx.stroke();
    }else if(p.type==='barrier'){
      const w=scale*.95,h=scale*.4,x=sx-w/2,y=base-h;
      ctx.fillStyle='#10191366';ctx.beginPath();ctx.ellipse(sx,base,w*.7,scale*.07,0,0,Math.PI*2);ctx.fill();
      ctx.fillStyle='#73786b';ctx.beginPath();ctx.moveTo(x+4,y+h);ctx.lineTo(x+w*.12,y);ctx.lineTo(x+w*.88,y);ctx.lineTo(x+w-4,y+h);ctx.closePath();ctx.fill();
      ctx.fillStyle='#aeb19a';ctx.beginPath();ctx.moveTo(x+w*.12,y);ctx.lineTo(x+w*.88,y);ctx.lineTo(x+w*.78,y+5);ctx.lineTo(x+w*.2,y+5);ctx.closePath();ctx.fill();
      ctx.fillStyle='#c5b77c';ctx.globalAlpha=.8;ctx.fillRect(x+w*.2,y+h*.48,w*.18,Math.max(2,h*.1));ctx.fillRect(x+w*.62,y+h*.48,w*.18,Math.max(2,h*.1));ctx.globalAlpha=1;
    }
    ctx.restore();
  });
  // Enemy silhouettes with layered uniform, helmet and equipment
  [...enemies].sort((a,b)=>Math.hypot(b.x-player.x,b.y-player.y)-Math.hypot(a.x-player.x,a.y-player.y)).forEach(e=>{
    const dx=e.x-player.x,dy=e.y-player.y,d=Math.hypot(dx,dy);
    let a=Math.atan2(dy,dx)-player.a;a=Math.atan2(Math.sin(a),Math.cos(a));
    if(Math.abs(a)>.66||d<.2)return;
    const sx=450+a/1.25*900;
    if(sx<0||sx>=900||d>depth[Math.floor(sx)]||blocked(player.x,player.y,e.x,e.y))return;
    // Distant soldiers lose contrast naturally into the battlefield haze.
    ctx.save();
    ctx.globalAlpha=Math.max(.48,1-Math.max(0,d-5)*.024);
    if(e.pegasus){
      const size=Math.min(285,410/d),y=horizon-size*.55;
      ctx.save();ctx.translate(sx,y+size*.56);
      const flap=Math.sin(now*.008)*size*.055;
      ctx.fillStyle='#111923';ctx.beginPath();ctx.ellipse(0,size*.18,size*.34,size*.22,0,0,Math.PI*2);ctx.fill();
      ctx.fillStyle='#d9e6ef';ctx.beginPath();ctx.ellipse(0,-size*.02,size*.36,size*.17,0,0,Math.PI*2);ctx.fill();
      ctx.fillStyle='#b8c9da';
      ctx.beginPath();ctx.moveTo(-size*.08,-size*.12);ctx.lineTo(-size*.25,-size*(.56+flap/size));ctx.lineTo(-size*.02,-size*.36);ctx.lineTo(size*.08,-size*.13);ctx.closePath();ctx.fill();
      ctx.beginPath();ctx.moveTo(size*.08,-size*.12);ctx.lineTo(size*.25,-size*(.56-flap/size));ctx.lineTo(size*.02,-size*.36);ctx.lineTo(-size*.08,-size*.13);ctx.closePath();ctx.fill();
      ctx.strokeStyle='#d9e6ef';ctx.lineWidth=Math.max(3,size*.055);ctx.lineCap='round';
      ctx.beginPath();ctx.moveTo(-size*.19,size*.10);ctx.lineTo(-size*.23,size*.43);ctx.moveTo(-size*.05,size*.12);ctx.lineTo(-size*.06,size*.44);ctx.moveTo(size*.14,size*.10);ctx.lineTo(size*.17,size*.43);ctx.moveTo(size*.27,size*.08);ctx.lineTo(size*.30,size*.39);ctx.stroke();
      ctx.fillStyle='#e8f0f6';ctx.beginPath();ctx.ellipse(size*.30,-size*.20,size*.14,size*.11,-.5,0,Math.PI*2);ctx.fill();
      ctx.fillStyle='#fff';ctx.beginPath();ctx.moveTo(size*.26,-size*.29);ctx.lineTo(size*.29,-size*.53);ctx.lineTo(size*.34,-size*.29);ctx.closePath();ctx.fill();
      ctx.fillStyle='#ffdf8a';ctx.shadowBlur=18;ctx.shadowColor='#ffcf69';ctx.beginPath();ctx.arc(size*.34,-size*.20,Math.max(2,size*.025),0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;
      ctx.restore();
      ctx.fillStyle='#fff';ctx.font='bold 12px monospace';ctx.fillText('PEGASUS — FINAL BOSS',sx-73,y-24);
      ctx.fillStyle='#090d12';ctx.fillRect(sx-size*.38,y-15,size*.76,8);
      ctx.fillStyle='#e6c66d';ctx.fillRect(sx-size*.37,y-14,size*.74*Math.max(0,e.hp/e.max),6);
      ctx.restore();
      return;
    }
    const size=Math.min(245,360/d*(e.boss?1.4:1)),y=horizon-size*.55,bodyW=size*.48;
    ctx.fillStyle='#080d0b88';ctx.beginPath();ctx.ellipse(sx,y+size*.93,bodyW*.72,size*.09,0,0,Math.PI*2);ctx.fill();
    // Natural leg silhouette, layered trousers and reinforced boots.
    ctx.save();
    const trouser=ctx.createLinearGradient(sx-bodyW*.4,y+size*.52,sx+bodyW*.4,y+size*.96);
    trouser.addColorStop(0,e.boss?'#694638':'#65735b');
    trouser.addColorStop(.45,e.boss?'#49352e':'#435744');
    trouser.addColorStop(1,e.boss?'#211f1a':'#192820');
    [-1,1].forEach(side=>{
      const lx=sx+side*bodyW*.21;
      ctx.fillStyle=trouser;ctx.strokeStyle='#101913';ctx.lineWidth=Math.max(1.5,size*.012);
      ctx.beginPath();
      ctx.moveTo(lx-bodyW*.12,y+size*.68);
      ctx.quadraticCurveTo(lx-bodyW*.16,y+size*.77,lx-bodyW*.13,y+size*.91);
      ctx.lineTo(lx+bodyW*.12,y+size*.91);
      ctx.quadraticCurveTo(lx+bodyW*.16,y+size*.77,lx+bodyW*.12,y+size*.68);
      ctx.closePath();ctx.fill();ctx.stroke();
      ctx.fillStyle=e.boss?'#302822':'#344a38';
      ctx.beginPath();ctx.roundRect(lx-bodyW*.135,y+size*.76,bodyW*.27,size*.105,Math.max(2,size*.025));ctx.fill();
      ctx.strokeStyle='rgba(195,200,168,.36)';ctx.lineWidth=Math.max(1,size*.008);
      ctx.beginPath();ctx.moveTo(lx-bodyW*.1,y+size*.81);ctx.lineTo(lx+bodyW*.1,y+size*.81);ctx.stroke();
      // Ankle cuff and shaped boot.
      ctx.fillStyle='#17211b';ctx.fillRect(lx-bodyW*.14,y+size*.895,bodyW*.28,size*.045);
      const boot=ctx.createLinearGradient(lx-bodyW*.14,y+size*.91,lx+bodyW*.16,y+size);
      boot.addColorStop(0,'#596052');boot.addColorStop(.45,'#29372e');boot.addColorStop(1,'#101813');
      ctx.fillStyle=boot;ctx.strokeStyle='#0b120e';ctx.lineWidth=Math.max(1.5,size*.012);
      ctx.beginPath();ctx.moveTo(lx-bodyW*.13,y+size*.91);ctx.lineTo(lx+bodyW*.1,y+size*.91);
      ctx.lineTo(lx+bodyW*.17,y+size*.975);ctx.quadraticCurveTo(lx+bodyW*.17,y+size,lx+bodyW*.07,y+size);
      ctx.lineTo(lx-bodyW*.15,y+size*.99);ctx.quadraticCurveTo(lx-bodyW*.2,y+size*.97,lx-bodyW*.13,y+size*.91);
      ctx.closePath();ctx.fill();ctx.stroke();
      ctx.strokeStyle='rgba(203,207,181,.55)';ctx.lineWidth=Math.max(1,size*.008);
      for(let n=0;n<3;n++){ctx.beginPath();ctx.moveTo(lx-bodyW*.07,y+size*(.928+n*.018));ctx.lineTo(lx+bodyW*.065,y+size*(.925+n*.018));ctx.stroke()}
      ctx.fillStyle='#090f0c';ctx.fillRect(lx-bodyW*.17,y+size*.988,bodyW*.34,Math.max(2,size*.014));
    });

    // Torso silhouette with a tapered waist and rounded shoulder line.
    const body=ctx.createLinearGradient(sx-bodyW*.5,y+size*.3,sx+bodyW*.5,y+size*.78);
    body.addColorStop(0,e.boss?'#88604b':'#71836b');
    body.addColorStop(.28,e.boss?'#66483a':'#526a53');
    body.addColorStop(.72,e.boss?'#49352e':'#344b3b');
    body.addColorStop(1,e.boss?'#29231e':'#1d2e25');
    ctx.fillStyle=body;ctx.strokeStyle='#111a14';ctx.lineWidth=Math.max(1.5,size*.014);
    ctx.beginPath();
    ctx.moveTo(sx-bodyW*.47,y+size*.4);
    ctx.quadraticCurveTo(sx-bodyW*.43,y+size*.29,sx-bodyW*.17,y+size*.3);
    ctx.quadraticCurveTo(sx,y+size*.34,sx+bodyW*.17,y+size*.3);
    ctx.quadraticCurveTo(sx+bodyW*.43,y+size*.29,sx+bodyW*.47,y+size*.4);
    ctx.lineTo(sx+bodyW*.32,y+size*.75);
    ctx.quadraticCurveTo(sx,y+size*.8,sx-bodyW*.32,y+size*.75);
    ctx.closePath();ctx.fill();ctx.stroke();

    // Sleeves, elbow guards and gloves.
    ctx.lineCap='round';
    ctx.strokeStyle='#101913';ctx.lineWidth=Math.max(5,size*.11);
    ctx.beginPath();
    ctx.moveTo(sx-bodyW*.39,y+size*.42);ctx.quadraticCurveTo(sx-bodyW*.52,y+size*.51,sx-bodyW*.48,y+size*.65);
    ctx.moveTo(sx+bodyW*.39,y+size*.42);ctx.quadraticCurveTo(sx+bodyW*.53,y+size*.51,sx+bodyW*.48,y+size*.65);
    ctx.stroke();
    ctx.strokeStyle=e.boss?'#67483a':'#50674e';ctx.lineWidth=Math.max(3.5,size*.075);
    ctx.stroke();
    ctx.strokeStyle='rgba(193,202,169,.42)';ctx.lineWidth=Math.max(1,size*.009);
    ctx.beginPath();
    ctx.moveTo(sx-bodyW*.43,y+size*.47);ctx.lineTo(sx-bodyW*.49,y+size*.58);
    ctx.moveTo(sx+bodyW*.43,y+size*.47);ctx.lineTo(sx+bodyW*.49,y+size*.58);ctx.stroke();
    [-1,1].forEach(side=>{
      const ax=sx+side*bodyW*.49;
      ctx.fillStyle='#26352b';ctx.strokeStyle='#9ba489';ctx.lineWidth=Math.max(1,size*.008);
      ctx.beginPath();ctx.roundRect(ax-bodyW*.07,y+size*.55,bodyW*.14,size*.105,Math.max(2,size*.02));ctx.fill();ctx.stroke();
      ctx.fillStyle='#101a14';ctx.beginPath();ctx.ellipse(ax,y+size*.67,bodyW*.075,size*.045,0,0,Math.PI*2);ctx.fill();
    });

    // Neck, shaded face and helmet with a raised rim and side headset.
    ctx.fillStyle='#4c4436';ctx.beginPath();ctx.roundRect(sx-size*.075,y+size*.225,size*.15,size*.11,Math.max(2,size*.02));ctx.fill();
    const face=ctx.createLinearGradient(sx-size*.12,y+size*.17,sx+size*.1,y+size*.3);
    face.addColorStop(0,'#d0b38e');face.addColorStop(.48,'#a58b6c');face.addColorStop(1,'#665b49');
    ctx.fillStyle=face;ctx.beginPath();ctx.ellipse(sx,y+size*.245,size*.105,size*.12,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='rgba(39,35,27,.48)';ctx.beginPath();ctx.ellipse(sx,y+size*.29,size*.07,size*.045,0,0,Math.PI*2);ctx.fill();
    const helmet=ctx.createLinearGradient(sx-size*.16,y+size*.06,sx+size*.16,y+size*.23);
    helmet.addColorStop(0,e.boss?'#92705b':'#75826b');
    helmet.addColorStop(.4,e.boss?'#514139':'#40533f');
    helmet.addColorStop(1,e.boss?'#201e1a':'#1b2921');
    ctx.fillStyle=helmet;ctx.strokeStyle='#101813';ctx.lineWidth=Math.max(1.5,size*.014);
    ctx.beginPath();
    ctx.moveTo(sx-size*.15,y+size*.21);
    ctx.quadraticCurveTo(sx-size*.18,y+size*.08,sx,y+size*.055);
    ctx.quadraticCurveTo(sx+size*.18,y+size*.08,sx+size*.15,y+size*.21);
    ctx.quadraticCurveTo(sx,y+size*.26,sx-size*.15,y+size*.21);
    ctx.closePath();ctx.fill();ctx.stroke();
    ctx.strokeStyle='rgba(210,214,188,.65)';ctx.lineWidth=Math.max(1,size*.01);
    ctx.beginPath();ctx.arc(sx,y+size*.19,size*.145,Math.PI*1.08,Math.PI*1.92);ctx.stroke();
    ctx.fillStyle='#121d17';ctx.beginPath();ctx.roundRect(sx-size*.15,y+size*.205,size*.30,size*.035,Math.max(1,size*.008));ctx.fill();
    [-1,1].forEach(side=>{
      ctx.fillStyle='#17231c';ctx.beginPath();ctx.roundRect(sx+side*size*.13-size*.025,y+size*.17,size*.05,size*.11,Math.max(1,size*.01));ctx.fill();
      ctx.fillStyle='#9ba58a';ctx.beginPath();ctx.arc(sx+side*size*.15,y+size*.225,size*.018,0,Math.PI*2);ctx.fill();
    });
    ctx.restore();
     // Clearly visible fictional sci-fi blaster for every enemy.
     // Its bright energy core and muzzle make it readable even at a distance.
     ctx.save();
     const blasterLength=Math.max(19,Math.min(76,size*.62));
     const blasterHeight=Math.max(5,blasterLength*.19);
     ctx.translate(sx+bodyW*.02,y+size*.59);
     ctx.rotate(-.10);
     ctx.lineJoin='round';
     ctx.fillStyle='#080e0c';
     ctx.strokeStyle='#aab79b';
     ctx.lineWidth=Math.max(1.2,blasterLength*.025);
     ctx.beginPath();
     ctx.moveTo(-blasterLength*.55,-blasterHeight*.28);
     ctx.lineTo(-blasterLength*.38,-blasterHeight*.52);
     ctx.lineTo(blasterLength*.48,-blasterHeight*.40);
     ctx.lineTo(blasterLength*.61,-blasterHeight*.12);
     ctx.lineTo(blasterLength*.57,blasterHeight*.22);
     ctx.lineTo(-blasterLength*.45,blasterHeight*.38);
     ctx.closePath();ctx.fill();ctx.stroke();
     ctx.fillStyle=e.boss?'#75483a':'#526b57';
     ctx.fillRect(-blasterLength*.34,-blasterHeight*.34,blasterLength*.68,blasterHeight*.68);
     ctx.fillStyle='#1c2a25';
     ctx.fillRect(-blasterLength*.20,blasterHeight*.34,blasterLength*.18,blasterHeight*.70);
     ctx.fillStyle=e.boss?'#9b7456':'#586b5d';
     ctx.shadowBlur=Math.max(4,blasterLength*.14);
     ctx.shadowColor=e.boss?'#8d6247':'#49594d';
     ctx.fillRect(-blasterLength*.08,-blasterHeight*.18,blasterLength*.27,blasterHeight*.36);
     ctx.shadowBlur=0;
     ctx.fillStyle='#c8d7c5';
     ctx.fillRect(blasterLength*.20,-blasterHeight*.25,blasterLength*.34,blasterHeight*.50);
     ctx.fillStyle='#17231f';
     ctx.fillRect(blasterLength*.47,-blasterHeight*.16,blasterLength*.15,blasterHeight*.32);
     ctx.fillStyle=e.boss?'#c6a06e':'#9aa78d';
     ctx.beginPath();ctx.arc(blasterLength*.58,0,Math.max(2,blasterHeight*.38),0,Math.PI*2);ctx.fill();
     ctx.fillStyle='#26342d';
     ctx.fillRect(-blasterLength*.04,blasterHeight*.25,blasterLength*.14,blasterHeight*.56);
     ctx.strokeStyle='#d9e4ce';ctx.lineWidth=Math.max(1,blasterLength*.018);
     ctx.beginPath();ctx.moveTo(-blasterLength*.30,-blasterHeight*.20);ctx.lineTo(blasterLength*.17,-blasterHeight*.20);ctx.stroke();
     ctx.restore();
    // Layered field uniform details: padded carrier, straps, utility pouches and helmet rim.
    const plate=ctx.createLinearGradient(sx-bodyW*.25,y+size*.39,sx+bodyW*.24,y+size*.72);
    plate.addColorStop(0,e.boss?'#8a5540':'#71816a');
    plate.addColorStop(.48,e.boss?'#594238':'#465a49');
    plate.addColorStop(1,e.boss?'#302923':'#26372e');
    ctx.fillStyle=plate;
    ctx.beginPath();ctx.moveTo(sx-bodyW*.24,y+size*.40);ctx.lineTo(sx+bodyW*.24,y+size*.40);ctx.lineTo(sx+bodyW*.20,y+size*.70);ctx.quadraticCurveTo(sx,y+size*.75,sx-bodyW*.20,y+size*.70);ctx.closePath();ctx.fill();
    ctx.strokeStyle='rgba(202,207,180,.28)';ctx.lineWidth=Math.max(1,size*.009);
    ctx.beginPath();ctx.moveTo(sx-bodyW*.17,y+size*.43);ctx.lineTo(sx-bodyW*.14,y+size*.68);ctx.moveTo(sx+bodyW*.17,y+size*.43);ctx.lineTo(sx+bodyW*.14,y+size*.68);ctx.stroke();
    // Chest webbing and small equipment pouches.
    ctx.strokeStyle='rgba(15,22,18,.72)';ctx.lineWidth=Math.max(2,size*.027);
    ctx.beginPath();ctx.moveTo(sx-bodyW*.19,y+size*.46);ctx.lineTo(sx+bodyW*.19,y+size*.46);ctx.moveTo(sx-bodyW*.18,y+size*.59);ctx.lineTo(sx+bodyW*.18,y+size*.59);ctx.stroke();
    for(let pouch=0;pouch<3;pouch++){
      const pouchX=sx-bodyW*.18+pouch*bodyW*.18;
      ctx.fillStyle=pouch===1?'#344538':'#29392f';
      ctx.fillRect(pouchX,y+size*.61,bodyW*.14,size*.105);
      ctx.strokeStyle='rgba(190,194,162,.36)';ctx.lineWidth=Math.max(1,size*.008);
      ctx.strokeRect(pouchX,y+size*.61,bodyW*.14,size*.105);
      ctx.fillStyle='rgba(190,194,162,.5)';ctx.fillRect(pouchX+bodyW*.035,y+size*.63,bodyW*.07,Math.max(1,size*.012));
    }
    // Reinforced knees, boot highlights and sleeve seams.
    ctx.fillStyle='#465545';ctx.fillRect(sx-bodyW*.34,y+size*.76,bodyW*.25,size*.105);ctx.fillRect(sx+bodyW*.09,y+size*.76,bodyW*.25,size*.105);
    ctx.strokeStyle='rgba(177,190,156,.35)';ctx.lineWidth=Math.max(1,size*.012);
    ctx.beginPath();ctx.moveTo(sx-bodyW*.34,y+size*.81);ctx.lineTo(sx-bodyW*.09,y+size*.81);ctx.moveTo(sx+bodyW*.09,y+size*.81);ctx.lineTo(sx+bodyW*.34,y+size*.81);ctx.stroke();
    ctx.fillStyle='rgba(190,198,174,.3)';ctx.fillRect(sx-bodyW*.39,y+size*.96,bodyW*.28,Math.max(1,size*.012));ctx.fillRect(sx+bodyW*.08,y+size*.96,bodyW*.28,Math.max(1,size*.012));
    // Helmet shell rim, subtle visor and headset.
    ctx.strokeStyle='rgba(184,194,166,.55)';ctx.lineWidth=Math.max(1,size*.018);
    ctx.beginPath();ctx.arc(sx,y+size*.205,size*.145,Math.PI*1.08,Math.PI*1.92);ctx.stroke();
    ctx.fillStyle='rgba(13,23,21,.72)';ctx.fillRect(sx-size*.105,y+size*.225,size*.21,size*.025);
    ctx.fillStyle='#9aa58c';ctx.beginPath();ctx.arc(sx-size*.14,y+size*.25,size*.027,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#d0d6bd';ctx.fillRect(sx-size*.145,y+size*.245,size*.018,size*.055);
    // health bar
    ctx.fillStyle='#080d0b';ctx.fillRect(sx-size*.31,y-13,size*.62,7);
    ctx.fillStyle='#ce5146';ctx.fillRect(sx-size*.30,y-12,size*.60*Math.max(0,e.hp/e.max),5);
    if(e.boss&&!e.pegasus){ctx.fillStyle='#fff';ctx.font='bold 11px monospace';ctx.fillText('BOSS',sx-17,y-20)}
    ctx.restore();
  });
  // Draw other real players in the 5v5 match.
  if(mode==='5V5'&&onlineReady){
    Object.values(teamPlayers).forEach(p=>{
      if(p.id===myPlayerId||p.hp<=0)return;
      const dx=p.x-player.x,dy=p.y-player.y,d=Math.hypot(dx,dy);let a=Math.atan2(dy,dx)-player.a;a=Math.atan2(Math.sin(a),Math.cos(a));
      if(Math.abs(a)>.66||d<.2)return;
      const sx=450+a/1.25*900;if(sx<0||sx>=900||d>depth[Math.floor(sx)]||blocked(player.x,player.y,p.x,p.y))return;
      const size=Math.min(210,350/d),y=horizon-size*.56,w=size*.46;
      ctx.fillStyle='#07100d99';ctx.beginPath();ctx.ellipse(sx,y+size*.94,w*.7,size*.08,0,0,Math.PI*2);ctx.fill();
      ctx.fillStyle=p.team==='BLUE'?'#315f9a':'#9a3939';ctx.fillRect(sx-w*.34,y+size*.39,w*.68,size*.39);
      ctx.fillStyle='#9b8d72';ctx.beginPath();ctx.arc(sx,y+size*.25,size*.105,0,Math.PI*2);ctx.fill();
      ctx.fillStyle='#27313c';ctx.beginPath();ctx.arc(sx,y+size*.21,size*.15,Math.PI,Math.PI*2);ctx.fill();
      ctx.fillStyle='#fff';ctx.font='bold 10px monospace';ctx.fillText(p.team,sx-14,y-20);
      ctx.fillStyle='#08100e';ctx.fillRect(sx-size*.31,y-13,size*.62,7);
      ctx.fillStyle=p.team==='BLUE'?'#62a8e8':'#e36a62';ctx.fillRect(sx-size*.30,y-12,size*.60*Math.max(0,p.hp/100),5);
    });
  }
  // Render the connected human opponent as a distinct field character.
  if(mode==='DUEL'&&onlineReady&&remotePlayer){
    const dx=remotePlayer.x-player.x,dy=remotePlayer.y-player.y,d=Math.hypot(dx,dy);
    let a=Math.atan2(dy,dx)-player.a;a=Math.atan2(Math.sin(a),Math.cos(a));
    if(Math.abs(a)<.66&&d>.2){
      const sx=450+a/1.25*900;
      if(sx>=0&&sx<900&&d<depth[Math.floor(sx)]&&!blocked(player.x,player.y,remotePlayer.x,remotePlayer.y)){
        const size=Math.min(210,350/d),y=horizon-size*.56,w=size*.46;
        ctx.fillStyle='#07100d99';ctx.beginPath();ctx.ellipse(sx,y+size*.94,w*.7,size*.08,0,0,Math.PI*2);ctx.fill();
        ctx.fillStyle='#233e66';ctx.fillRect(sx-w*.34,y+size*.39,w*.68,size*.39);
        ctx.fillStyle='#9b8d72';ctx.beginPath();ctx.arc(sx,y+size*.25,size*.105,0,Math.PI*2);ctx.fill();
        ctx.fillStyle='#27313c';ctx.beginPath();ctx.arc(sx,y+size*.21,size*.15,Math.PI,Math.PI*2);ctx.fill();
        ctx.fillStyle='#18232d';ctx.fillRect(sx-w*.28,y+size*.76,w*.22,size*.2);ctx.fillRect(sx+w*.06,y+size*.76,w*.22,size*.2);
        ctx.fillStyle='#8de4d4';ctx.fillRect(sx+w*.15,y+size*.54,w*.42,Math.max(3,size*.045));
        ctx.fillStyle='#08100e';ctx.fillRect(sx-size*.31,y-13,size*.62,7);
        ctx.fillStyle='#62c7a2';ctx.fillRect(sx-size*.30,y-12,size*.60*Math.max(0,remotePlayer.hp/100),5);
        ctx.fillStyle='#fff';ctx.font='bold 11px monospace';ctx.fillText('PLAYER 2',sx-28,y-20);
      }
    }
  }
  // Enemy energy bolts are harmless-looking arcade projectiles, not realistic weapon effects.
  enemyBolts.forEach(b=>{const dx=b.x-player.x,dy=b.y-player.y,d=Math.hypot(dx,dy);let a=Math.atan2(dy,dx)-player.a;a=Math.atan2(Math.sin(a),Math.cos(a));if(Math.abs(a)>.66||d<.1)return;const sx=450+a/1.25*900;if(sx<0||sx>=900||d>depth[Math.floor(sx)]||blocked(player.x,player.y,b.x,b.y))return;const size=Math.max(3,18/d);ctx.save();ctx.shadowBlur=18;ctx.shadowColor='#ffb34d';ctx.fillStyle='#ffd36b';ctx.beginPath();ctx.arc(sx,horizon+Math.min(210,150/d),size,0,Math.PI*2);ctx.fill();ctx.restore()});
  // Shot tracer and hit marker flash
  if(shotFx&&now<shotFx.until&&shotFx.target){
    const dx=shotFx.target.x-player.x,dy=shotFx.target.y-player.y;
    let a=Math.atan2(dy,dx)-player.a;a=Math.atan2(Math.sin(a),Math.cos(a));
    const sx=450+a/1.25*900;
    ctx.strokeStyle='#e9d69a';ctx.globalAlpha=.65;ctx.lineWidth=2;
    ctx.beginPath();ctx.moveTo(450,horizon+165);ctx.lineTo(sx,horizon+24);ctx.stroke();ctx.globalAlpha=1;
  }
  // Crosshair
  ctx.strokeStyle='#f4e7c5';ctx.lineWidth=2;
  ctx.beginPath();ctx.moveTo(438,horizon);ctx.lineTo(462,horizon);ctx.moveTo(450,horizon-12);ctx.lineTo(450,horizon+12);ctx.stroke();
  if(mode==='BATTLE ROYALE'){
    // Detailed third-person field operator. This is the active 2D avatar used by Battle Royale.
    const bob=Math.sin(footstepPhase)*2.4;
    ctx.save();
    ctx.translate(450+cameraKick*5,520+bob);
    ctx.lineJoin='round';
    ctx.lineCap='round';

    // Ground contact and soft cast shadow.
    const shadow=ctx.createRadialGradient(0,-5,5,0,-5,68);
    shadow.addColorStop(0,'rgba(3,8,7,.58)');
    shadow.addColorStop(1,'rgba(3,8,7,0)');
    ctx.fillStyle=shadow;ctx.beginPath();ctx.ellipse(0,-5,70,16,0,0,Math.PI*2);ctx.fill();

    // Cargo trousers: shaped legs, cloth panels and natural highlights.
    const trouser=ctx.createLinearGradient(-42,-95,45,-18);
    trouser.addColorStop(0,'#71816a');trouser.addColorStop(.34,'#4e634f');
    trouser.addColorStop(.72,'#34483b');trouser.addColorStop(1,'#1b2a24');
    ctx.fillStyle=trouser;ctx.strokeStyle='#17231d';ctx.lineWidth=3;
    ctx.beginPath();
    ctx.moveTo(-31,-111);ctx.quadraticCurveTo(-39,-91,-34,-66);
    ctx.lineTo(-30,-29);ctx.quadraticCurveTo(-28,-20,-13,-22);
    ctx.lineTo(-7,-72);ctx.lineTo(7,-72);ctx.lineTo(13,-22);
    ctx.quadraticCurveTo(29,-19,32,-29);ctx.lineTo(35,-69);
    ctx.quadraticCurveTo(40,-94,29,-111);ctx.closePath();ctx.fill();ctx.stroke();

    // Fabric highlights, seams and cargo pockets.
    ctx.strokeStyle='rgba(191,202,167,.32)';ctx.lineWidth=2;
    ctx.beginPath();
    ctx.moveTo(-27,-101);ctx.quadraticCurveTo(-21,-77,-24,-38);
    ctx.moveTo(27,-101);ctx.quadraticCurveTo(21,-77,24,-38);
    ctx.moveTo(-6,-83);ctx.lineTo(-10,-34);
    ctx.moveTo(7,-83);ctx.lineTo(11,-34);ctx.stroke();
    ctx.fillStyle='#293b30';ctx.strokeStyle='#849078';ctx.lineWidth=1.2;
    [[-31,-75],[18,-75]].forEach(([x,y])=>{
      ctx.beginPath();ctx.roundRect(x,y,14,21,3);ctx.fill();ctx.stroke();
      ctx.fillStyle='#66745a';ctx.fillRect(x+2,y+3,10,3);
      ctx.fillStyle='#293b30';
    });
    // Reinforced knee pads.
    [-19,19].forEach(x=>{
      const g=ctx.createLinearGradient(x-9,-59,x+9,-43);
      g.addColorStop(0,'#87917a');g.addColorStop(.45,'#465647');g.addColorStop(1,'#202d26');
      ctx.fillStyle=g;ctx.strokeStyle='#17231d';ctx.lineWidth=2;
      ctx.beginPath();ctx.roundRect(x-10,-60,20,17,5);ctx.fill();ctx.stroke();
      ctx.strokeStyle='rgba(198,205,174,.35)';ctx.lineWidth=1;
      ctx.beginPath();ctx.moveTo(x-6,-55);ctx.lineTo(x+6,-55);ctx.stroke();
    });

    // Combat boots with toe caps, soles, laces and ankle collars.
    [-20,20].forEach(x=>{
      ctx.fillStyle='#111a16';ctx.beginPath();ctx.roundRect(x-12,-31,25,12,4);ctx.fill();
      const boot=ctx.createLinearGradient(x-10,-28,x+12,-3);
      boot.addColorStop(0,'#586052');boot.addColorStop(.42,'#29362e');boot.addColorStop(1,'#101915');
      ctx.fillStyle=boot;ctx.strokeStyle='#0a100d';ctx.lineWidth=2;
      ctx.beginPath();ctx.moveTo(x-10,-31);ctx.lineTo(x+9,-31);ctx.lineTo(x+13,-9);
      ctx.quadraticCurveTo(x+12,-3,x+4,-3);ctx.lineTo(x-13,-5);
      ctx.quadraticCurveTo(x-17,-10,x-10,-31);ctx.closePath();ctx.fill();ctx.stroke();
      ctx.strokeStyle='#a0a58b';ctx.lineWidth=1;
      for(let k=0;k<3;k++){ctx.beginPath();ctx.moveTo(x-6+k*3,-25+k*4);ctx.lineTo(x+5+k*2,-23+k*4);ctx.stroke()}
      ctx.fillStyle='#090f0c';ctx.fillRect(x-14,-5,29,4);
      ctx.strokeStyle='rgba(190,198,171,.3)';ctx.beginPath();ctx.moveTo(x-8,-12);ctx.lineTo(x+8,-12);ctx.stroke();
    });

    // Backpack behind the operator: padded body, side pouches, straps and buckles.
    const pack=ctx.createLinearGradient(-32,-183,34,-112);
    pack.addColorStop(0,'#788065');pack.addColorStop(.28,'#4c5e4a');
    pack.addColorStop(.75,'#2d4035');pack.addColorStop(1,'#182720');
    ctx.fillStyle=pack;ctx.strokeStyle='#101a15';ctx.lineWidth=3;
    ctx.beginPath();ctx.moveTo(-25,-180);ctx.quadraticCurveTo(-34,-177,-34,-164);
    ctx.lineTo(-32,-121);ctx.quadraticCurveTo(-30,-113,-20,-112);
    ctx.lineTo(21,-112);ctx.quadraticCurveTo(33,-114,33,-125);
    ctx.lineTo(31,-166);ctx.quadraticCurveTo(28,-180,17,-182);ctx.closePath();ctx.fill();ctx.stroke();
    ctx.fillStyle='#35483a';ctx.beginPath();ctx.roundRect(-26,-169,52,42,7);ctx.fill();
    ctx.fillStyle='#68745a';ctx.beginPath();ctx.roundRect(-19,-176,38,17,5);ctx.fill();
    ctx.strokeStyle='rgba(194,201,166,.4)';ctx.lineWidth=1.5;
    ctx.beginPath();ctx.moveTo(-23,-163);ctx.lineTo(23,-163);ctx.moveTo(-20,-126);ctx.lineTo(20,-126);ctx.stroke();
    [-1,1].forEach(side=>{
      ctx.fillStyle='#293a30';ctx.beginPath();ctx.roundRect(side*27-5,-157,11,29,4);ctx.fill();
      ctx.strokeStyle='#849078';ctx.lineWidth=1;ctx.stroke();
      ctx.fillStyle='#9b9d7b';ctx.fillRect(side*27-2,-149,5,3);
    });
    ctx.fillStyle='#17251e';ctx.fillRect(-7,-183,14,8);
    ctx.fillStyle='#a7a787';ctx.fillRect(-5,-181,10,2);

    // Upper body and shaped field jacket.
    const jacket=ctx.createLinearGradient(-48,-197,52,-105);
    jacket.addColorStop(0,'#65765f');jacket.addColorStop(.22,'#4f654f');
    jacket.addColorStop(.56,'#344b3c');jacket.addColorStop(.86,'#26382e');jacket.addColorStop(1,'#17251e');
    ctx.fillStyle=jacket;ctx.strokeStyle='#111b15';ctx.lineWidth=3;
    ctx.beginPath();
    ctx.moveTo(-27,-190);ctx.quadraticCurveTo(-38,-184,-43,-169);
    ctx.lineTo(-39,-132);ctx.quadraticCurveTo(-35,-117,-25,-111);
    ctx.lineTo(25,-111);ctx.quadraticCurveTo(37,-117,40,-133);
    ctx.lineTo(43,-169);ctx.quadraticCurveTo(37,-185,26,-190);
    ctx.quadraticCurveTo(0,-201,-27,-190);ctx.closePath();ctx.fill();ctx.stroke();

    // Sleeves and articulated elbows, with visible cloth folds.
    const sleeve=ctx.createLinearGradient(-55,-183,58,-123);
    sleeve.addColorStop(0,'#78846a');sleeve.addColorStop(.35,'#4a604a');sleeve.addColorStop(1,'#1d2c24');
    ctx.strokeStyle='#111a14';ctx.lineWidth=17;
    ctx.beginPath();ctx.moveTo(-32,-177);ctx.quadraticCurveTo(-47,-168,-48,-147);ctx.lineTo(-42,-124);
    ctx.moveTo(32,-177);ctx.quadraticCurveTo(46,-167,48,-151);ctx.lineTo(52,-139);ctx.stroke();
    ctx.strokeStyle=sleeve;ctx.lineWidth=12;ctx.stroke();
    ctx.strokeStyle='rgba(195,203,170,.38)';ctx.lineWidth=1.5;
    ctx.beginPath();ctx.moveTo(-42,-163);ctx.lineTo(-48,-146);ctx.moveTo(-40,-139);ctx.lineTo(-35,-130);
    ctx.moveTo(40,-164);ctx.lineTo(47,-150);ctx.moveTo(45,-145);ctx.lineTo(50,-137);ctx.stroke();
    // Elbow pads and wrist guards.
    [-47,49].forEach((x,idx)=>{
      ctx.fillStyle='#26382e';ctx.strokeStyle='#9aa184';ctx.lineWidth=1.2;
      ctx.beginPath();ctx.roundRect(x-6,-151,12,14,4);ctx.fill();ctx.stroke();
    });

    // Armoured carrier over jacket, with padded panels and stitching.
    const carrier=ctx.createLinearGradient(-34,-183,35,-111);
    carrier.addColorStop(0,'#718066');carrier.addColorStop(.24,'#52664d');
    carrier.addColorStop(.65,'#354b3a');carrier.addColorStop(1,'#202f27');
    ctx.fillStyle=carrier;ctx.strokeStyle='#152119';ctx.lineWidth=3;
    ctx.beginPath();ctx.moveTo(-26,-183);ctx.lineTo(26,-183);ctx.quadraticCurveTo(34,-178,33,-165);
    ctx.lineTo(29,-119);ctx.quadraticCurveTo(0,-108,-29,-119);ctx.lineTo(-33,-165);
    ctx.quadraticCurveTo(-34,-178,-26,-183);ctx.closePath();ctx.fill();ctx.stroke();
    // Rear armour plates, seams and MOLLE webbing.
    ctx.fillStyle='rgba(16,27,21,.42)';ctx.beginPath();ctx.roundRect(-22,-171,44,39,5);ctx.fill();
    ctx.strokeStyle='rgba(193,203,164,.42)';ctx.lineWidth=1.3;
    for(let row=0;row<4;row++){
      const yy=-166+row*8;
      ctx.beginPath();ctx.moveTo(-20,yy);ctx.lineTo(20,yy);ctx.stroke();
    }
    [-1,1].forEach(side=>{
      ctx.strokeStyle='#9ca587';ctx.lineWidth=4;
      ctx.beginPath();ctx.moveTo(side*22,-181);ctx.lineTo(side*13,-126);ctx.stroke();
      ctx.strokeStyle='#26372d';ctx.lineWidth=2;
      ctx.beginPath();ctx.moveTo(side*22,-181);ctx.lineTo(side*13,-126);ctx.stroke();
      ctx.fillStyle='#b0ad88';ctx.fillRect(side*17-2,-151,5,6);
    });
    // Utility pouches and radio on the belt.
    for(let n=0;n<3;n++){
      const x=-19+n*19;
      ctx.fillStyle=n===1?'#4d5d45':'#273a30';ctx.strokeStyle='#9ba387';ctx.lineWidth=1;
      ctx.beginPath();ctx.roundRect(x,-125,16,13,2);ctx.fill();ctx.stroke();
      ctx.fillStyle='#a7a587';ctx.fillRect(x+5,-122,6,2);
    }
    ctx.fillStyle='#111b15';ctx.fillRect(-28,-112,56,8);
    ctx.fillStyle='#a6a184';ctx.fillRect(-5,-112,10,8);
    ctx.fillStyle='#24372c';ctx.fillRect(-9,-110,18,4);

    // Neck, helmet shell, padded rim and headset viewed from behind.
    ctx.fillStyle='#a18c70';ctx.beginPath();ctx.roundRect(-10,-202,20,18,5);ctx.fill();
    const helmet=ctx.createLinearGradient(-25,-247,24,-195);
    helmet.addColorStop(0,'#849078');helmet.addColorStop(.22,'#53634e');
    helmet.addColorStop(.64,'#2b3c31');helmet.addColorStop(1,'#111c17');
    ctx.fillStyle=helmet;ctx.strokeStyle='#101914';ctx.lineWidth=3;
    ctx.beginPath();ctx.moveTo(-23,-221);ctx.quadraticCurveTo(-24,-246,0,-248);
    ctx.quadraticCurveTo(24,-246,23,-221);ctx.lineTo(20,-204);
    ctx.quadraticCurveTo(0,-194,-20,-204);ctx.closePath();ctx.fill();ctx.stroke();
    ctx.strokeStyle='rgba(196,205,170,.64)';ctx.lineWidth=2;
    ctx.beginPath();ctx.moveTo(-19,-226);ctx.quadraticCurveTo(0,-243,19,-226);ctx.stroke();
    ctx.fillStyle='#18261f';ctx.beginPath();ctx.roundRect(-23,-217,46,8,4);ctx.fill();
    ctx.fillStyle='#849078';ctx.fillRect(-19,-214,38,2);
    [-1,1].forEach(side=>{
      ctx.fillStyle='#1a2922';ctx.beginPath();ctx.roundRect(side*19-5,-220,10,19,4);ctx.fill();
      ctx.fillStyle='#9aa386';ctx.beginPath();ctx.arc(side*19,-211,3.5,0,Math.PI*2);ctx.fill();
    });
    ctx.fillStyle='#26372d';ctx.beginPath();ctx.roundRect(-8,-203,16,5,2);ctx.fill();

    // Right hand gripping the selected item; keep the existing knife/firearm switch.
    ctx.fillStyle='#17231c';ctx.beginPath();ctx.roundRect(42,-143,18,14,5);ctx.fill();
    ctx.fillStyle='#66765a';ctx.beginPath();ctx.roundRect(45,-142,12,8,3);ctx.fill();
    if(knifeSelected){
      ctx.save();ctx.translate(52,-150);ctx.rotate(-.18);
      const handle=ctx.createLinearGradient(0,0,28,0);handle.addColorStop(0,'#282c27');handle.addColorStop(.5,'#795b3a');handle.addColorStop(1,'#30291f');
      ctx.fillStyle=handle;ctx.beginPath();ctx.roundRect(0,-3,28,12,3);ctx.fill();
      ctx.fillStyle='#b99a70';ctx.fillRect(5,-4,3,14);ctx.fillRect(22,-4,3,14);
      const blade=ctx.createLinearGradient(24,-12,72,8);blade.addColorStop(0,'#eef1e8');blade.addColorStop(.45,'#9ba9a5');blade.addColorStop(1,'#4d5b5d');
      ctx.fillStyle=blade;ctx.beginPath();ctx.moveTo(25,-4);ctx.lineTo(72,-14);ctx.lineTo(60,3);ctx.lineTo(25,8);ctx.closePath();ctx.fill();
      ctx.strokeStyle='#f5f7e9';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(29,-2);ctx.lineTo(64,-11);ctx.stroke();
      ctx.restore();
    }else{
      // Stylized fictional in-game energy weapon, drawn as a visual prop only.
      ctx.save();ctx.translate(48,-146);ctx.rotate(-.025);
      const weapon=ctx.createLinearGradient(0,-12,0,18);weapon.addColorStop(0,'#879284');weapon.addColorStop(.35,'#3a4b40');weapon.addColorStop(1,'#111a15');
      ctx.fillStyle='#0a100d';ctx.beginPath();ctx.roundRect(-14,-10,89,20,4);ctx.fill();
      ctx.fillStyle=weapon;ctx.beginPath();ctx.roundRect(-11,-9,78,15,3);ctx.fill();
      ctx.fillStyle='#18251e';ctx.fillRect(-5,-14,39,5);
      ctx.fillStyle='#9ba58a';ctx.fillRect(44,-6,21,3);
      ctx.fillStyle='#17221c';ctx.fillRect(4,5,14,14);
      ctx.fillStyle='#a3b4a1';ctx.fillRect(58,-4,14,7);
      ctx.fillStyle='#89977a';ctx.shadowBlur=3;ctx.shadowColor='#778b70';
      ctx.beginPath();ctx.arc(73,0,4,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;
      ctx.restore();
    }
    if(now<muzzleFlashUntil&&!knifeSelected){
      ctx.fillStyle='#f8d58a';ctx.beginPath();ctx.moveTo(123,-148);ctx.lineTo(148,-160);
      ctx.lineTo(140,-143);ctx.lineTo(153,-132);ctx.lineTo(126,-135);ctx.closePath();ctx.fill();
    }
    ctx.restore();
  }else{
 // First-person field viewmodel with layered materials, handguard, optic and gloves.
    ctx.save();
    ctx.translate(450+cameraKick*8,520+Math.sin(footstepPhase)*2);
    if(knifeSelected){
      ctx.save();ctx.translate(42,-42);ctx.rotate(-.32);
      const handle=ctx.createLinearGradient(-7,0,24,0);handle.addColorStop(0,'#292b27');handle.addColorStop(.5,'#795b3a');handle.addColorStop(1,'#30291f');
      ctx.fillStyle=handle;ctx.fillRect(-7,2,30,15);
      ctx.fillStyle='#d5b98b';ctx.fillRect(-5,3,4,13);ctx.fillRect(15,3,4,13);
      const blade=ctx.createLinearGradient(18,-12,66,10);blade.addColorStop(0,'#eef1e8');blade.addColorStop(.45,'#9ba9a5');blade.addColorStop(1,'#4d5b5d');
      ctx.fillStyle=blade;ctx.beginPath();ctx.moveTo(18,1);ctx.lineTo(72,-12);ctx.lineTo(57,12);ctx.lineTo(18,17);ctx.closePath();ctx.fill();
      ctx.strokeStyle='#f5f7e9';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(24,4);ctx.lineTo(62,-7);ctx.stroke();ctx.restore();
      // Gloved wrist remains visible beneath the utility knife.
      ctx.fillStyle='#25332b';ctx.beginPath();ctx.moveTo(5,-3);ctx.lineTo(27,-23);ctx.lineTo(56,-8);ctx.lineTo(48,13);ctx.lineTo(19,18);ctx.closePath();ctx.fill();
      ctx.fillStyle='#53604a';ctx.fillRect(13,1,31,5);
    }else{
      // Sleeves and gloves frame the model, with no change to the existing aiming controls.
      const sleeve=ctx.createLinearGradient(105,-8,205,18);sleeve.addColorStop(0,'#56634f');sleeve.addColorStop(.5,'#29372f');sleeve.addColorStop(1,'#151e1a');
      ctx.fillStyle=sleeve;
      ctx.beginPath();ctx.moveTo(78,28);ctx.lineTo(126,-22);ctx.lineTo(192,-8);ctx.lineTo(220,35);ctx.lineTo(203,95);ctx.lineTo(111,85);ctx.closePath();ctx.fill();
      ctx.strokeStyle='rgba(184,193,164,.3)';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(123,-12);ctx.lineTo(190,3);ctx.stroke();
      // Receiver and handguard, built from layered non-interactive shapes.
      ctx.save();ctx.translate(8,-35);ctx.rotate(-.025);
      ctx.fillStyle='#070c0b';ctx.beginPath();ctx.moveTo(-156,-7);ctx.lineTo(-126,-28);ctx.lineTo(-75,-27);ctx.lineTo(-58,-17);ctx.lineTo(104,-17);ctx.lineTo(145,-9);ctx.lineTo(148,6);ctx.lineTo(104,13);ctx.lineTo(-52,15);ctx.lineTo(-73,25);ctx.lineTo(-131,17);ctx.closePath();ctx.fill();
      const metal=ctx.createLinearGradient(0,-30,0,24);metal.addColorStop(0,'#899187');metal.addColorStop(.18,'#526157');metal.addColorStop(.52,'#29362f');metal.addColorStop(1,'#111a16');
      ctx.fillStyle=metal;ctx.beginPath();ctx.moveTo(-118,-20);ctx.lineTo(-62,-20);ctx.lineTo(-50,-13);ctx.lineTo(102,-13);ctx.lineTo(126,-7);ctx.lineTo(126,7);ctx.lineTo(99,12);ctx.lineTo(-55,12);ctx.lineTo(-72,20);ctx.lineTo(-119,13);ctx.closePath();ctx.fill();
      ctx.strokeStyle='rgba(208,216,194,.5)';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(-111,-17);ctx.lineTo(-64,-17);ctx.lineTo(-53,-10);ctx.lineTo(102,-10);ctx.stroke();
      // Top rail and compact optic silhouette.
      ctx.fillStyle='#0d1512';ctx.fillRect(-32,-29,84,7);
      for(let tooth=0;tooth<9;tooth++){ctx.fillStyle=tooth%2?'#667268':'#303d35';ctx.fillRect(-28+tooth*9,-32,4,4)}
      ctx.fillStyle='#17221d';ctx.fillRect(-3,-52,34,22);
      ctx.fillStyle='#829287';ctx.fillRect(2,-48,24,4);ctx.fillStyle='#101a17';ctx.fillRect(6,-44,17,13);
      ctx.fillStyle='rgba(142,205,190,.58)';ctx.fillRect(9,-41,11,5);
      // Barrel and muzzle collar.
      ctx.fillStyle='#151e19';ctx.fillRect(112,-8,47,7);ctx.fillStyle='#899188';ctx.fillRect(151,-10,8,11);
      ctx.fillStyle='#0a100d';ctx.fillRect(158,-9,9,9);
      // Magazine and grip.
      ctx.fillStyle='#101814';ctx.beginPath();ctx.moveTo(-24,11);ctx.lineTo(10,11);ctx.lineTo(14,66);ctx.lineTo(-2,73);ctx.lineTo(-20,60);ctx.closePath();ctx.fill();
      const mag=ctx.createLinearGradient(-18,0,12,0);mag.addColorStop(0,'#121a16');mag.addColorStop(.5,'#566154');mag.addColorStop(1,'#1b2620');
      ctx.fillStyle=mag;ctx.beginPath();ctx.moveTo(-20,13);ctx.lineTo(7,13);ctx.lineTo(10,59);ctx.lineTo(-2,66);ctx.lineTo(-17,56);ctx.closePath();ctx.fill();
      ctx.strokeStyle='rgba(207,214,191,.3)';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(-14,18);ctx.lineTo(-11,53);ctx.stroke();
      ctx.fillStyle='#18221c';ctx.beginPath();ctx.moveTo(36,9);ctx.lineTo(57,11);ctx.lineTo(51,48);ctx.lineTo(30,45);ctx.closePath();ctx.fill();
      // Support glove and wrist cuff.
      ctx.fillStyle='#303d32';ctx.beginPath();ctx.moveTo(45,-10);ctx.lineTo(82,-20);ctx.lineTo(111,-12);ctx.lineTo(112,8);ctx.lineTo(86,19);ctx.lineTo(51,11);ctx.closePath();ctx.fill();
      ctx.fillStyle='#69735d';ctx.beginPath();ctx.ellipse(91,-7,17,9,-.1,0,Math.PI*2);ctx.fill();
      ctx.fillStyle='#1b2720';ctx.fillRect(66,10,43,7);
      ctx.strokeStyle='rgba(204,210,187,.28)';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(72,13);ctx.lineTo(101,13);ctx.stroke();
      ctx.restore();
      // Receiver screws and subtle worn edges.
      ctx.fillStyle='#c1c8b5';[[-43,-5],[30,-5],[91,-5]].forEach(([x,y])=>{ctx.beginPath();ctx.arc(x,y,1.5,0,Math.PI*2);ctx.fill()});
      if(now<muzzleFlashUntil){
        const flash=ctx.createRadialGradient(166,-5,2,166,-5,38);
        flash.addColorStop(0,'rgba(255,249,211,.95)');flash.addColorStop(.3,'rgba(255,192,94,.58)');flash.addColorStop(1,'rgba(255,151,65,0)');
        ctx.fillStyle=flash;ctx.beginPath();ctx.arc(166,-5,38,0,Math.PI*2);ctx.fill();
      }
    }
    ctx.restore();
  }
  if(mode==='BATTLE ROYALE'){
    brLoot.forEach(item=>{
      const dx=item.x-player.x,dy=item.y-player.y,d=Math.hypot(dx,dy);
      let a=Math.atan2(dy,dx)-player.a;a=Math.atan2(Math.sin(a),Math.cos(a));
      if(Math.abs(a)>.66||d<.3)return;
      const sx=450+a/1.25*900;
      if(sx<0||sx>=900||d>depth[Math.floor(sx)]||blocked(player.x,player.y,item.x,item.y))return;
      const sy=horizon+Math.min(205,145/d);
      ctx.save();ctx.shadowBlur=14;ctx.shadowColor='#f4d56c';
      ctx.fillStyle=item.type==='med'?'#58d68d':item.type==='armor'?'#69b9e8':item.type==='weapon'?'#f0c75e':'#d8d8a0';
      ctx.fillRect(sx-6,sy-7,12,14);ctx.strokeStyle='#fff';ctx.strokeRect(sx-6,sy-7,12,14);ctx.restore();
    });
    ctx.fillStyle='#e7f2d5';ctx.font='bold 12px monospace';ctx.fillText('SAFE ZONE',18,24);ctx.fillStyle='#dce9d5';ctx.font='11px monospace';ctx.fillText('LOOT: '+brLoot.length+' DROPS',18,42);ctx.fillStyle='#b9dbe5';ctx.fillText('ZONE RADIUS: '+brZoneRadius.toFixed(1),18,59);
  }
  // Ground grit and small scattered stones in the foreground
  for(let i=0;i<34;i++){
    const x=(i*137+53)%900,y=390+(i*47%125),r=1+(i%3);
    ctx.fillStyle=i%2?'#c0b99522':'#0b120e35';ctx.beginPath();ctx.ellipse(x,y,r*1.7,r*.7,(i%5)*.3,0,Math.PI*2);ctx.fill();
  }
  // Fine surface grain catches the ambient light near the bottom of the frame.
  ctx.save();
  for(let i=0;i<44;i++){
    const x=(i*211+19)%900,y=430+(i*37%85);
    const shimmer=.025+.018*Math.sin(now*.0012+i*2.1);
    ctx.fillStyle='rgba(220,214,190,'+shimmer+')';
    ctx.fillRect(x,y,1+(i%3),1);
  }
  ctx.restore();
  // Subtle edge vignette for depth
  const vignette=ctx.createRadialGradient(450,260,170,450,260,560);
  vignette.addColorStop(0,'#00000000');vignette.addColorStop(1,'#050a08aa');
  ctx.fillStyle=vignette;ctx.fillRect(0,0,900,520);
  drawFieldFinish(now,horizon);
  drawPhotographicFinish(now,horizon);
  drawRealismPass(now,horizon);
  // Minimap: player position plus live enemy positions
  const mm=150,mx=900-mm-18,my=18,cell=mm/map[0].length;
  ctx.save();ctx.fillStyle='#08110ed9';ctx.fillRect(mx-7,my-7,mm+14,mm+14);
  ctx.strokeStyle='#9ba88c';ctx.lineWidth=2;ctx.strokeRect(mx-7,my-7,mm+14,mm+14);
  for(let gy=0;gy<map.length;gy++)for(let gx=0;gx<map[gy].length;gx++){
    const tile=map[gy][gx];if(tile==='0'){ctx.fillStyle=((gx+gy)%2)?'#596753':'#68745d'}
    else if(tile==='2')ctx.fillStyle='#687d7c';else if(tile==='3')ctx.fillStyle='#8a7658';else ctx.fillStyle='#66735e';
    ctx.fillRect(mx+gx*cell,my+gy*cell,cell+.3,cell+.3);
  }

  if(mode==='BATTLE ROYALE'){
    ctx.strokeStyle='#65d9e8';ctx.lineWidth=2;ctx.beginPath();ctx.arc(mx+brZoneCenter.x*cell,my+brZoneCenter.y*cell,brZoneRadius*cell,0,Math.PI*2);ctx.stroke();
    brLoot.forEach(item=>{ctx.fillStyle='#f0d36e';ctx.fillRect(mx+item.x*cell-2,my+item.y*cell-2,4,4)});
  }
  // Red dots are enemies; bosses use a larger orange marker.
  enemies.forEach(e=>{
    const ex=mx+e.x*cell,ey=my+e.y*cell;
    ctx.fillStyle=e.boss?'#ffad42':'#ff514d';
    ctx.beginPath();ctx.arc(ex,ey,e.boss?4.8:3.2,0,Math.PI*2);ctx.fill();
    if(e.boss){ctx.strokeStyle='#ffe0a0';ctx.lineWidth=1.3;ctx.beginPath();ctx.arc(ex,ey,7,0,Math.PI*2);ctx.stroke()}
  });
  if(mode==='5V5')Object.values(teamPlayers).forEach(p=>{if(p.id===myPlayerId||p.hp<=0)return;ctx.fillStyle=p.team==='BLUE'?'#62a8e8':'#e36a62';ctx.beginPath();ctx.arc(mx+p.x*cell,my+p.y*cell,3.2,0,Math.PI*2);ctx.fill()});
  const px=mx+player.x*cell,py=my+player.y*cell;
  ctx.strokeStyle='#f0d57c';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(px,py);ctx.lineTo(px+Math.cos(player.a)*10,py+Math.sin(player.a)*10);ctx.stroke();
  ctx.fillStyle='#ffe49a';ctx.beginPath();ctx.arc(px,py,3.5,0,Math.PI*2);ctx.fill();
  // Inventory slot: decorative fictional utility knife icon (no attack mechanic).
  if(mode==='BATTLE ROYALE'){
    ctx.save();
    const ix=24,iy=438;
    ctx.fillStyle='#101a18dd';ctx.fillRect(ix,iy,54,58);
    ctx.strokeStyle='#d6c69a';ctx.lineWidth=2;ctx.strokeRect(ix,iy,54,58);
    ctx.fillStyle='#e7f2d5';ctx.font='bold 10px monospace';ctx.fillText('1',ix+5,iy+12);
    ctx.save();ctx.translate(ix+27,iy+34);ctx.rotate(-.55);
    ctx.fillStyle='#c8d2d0';ctx.beginPath();ctx.moveTo(-2,-19);ctx.lineTo(5,-17);ctx.lineTo(3,5);ctx.lineTo(-3,5);ctx.closePath();ctx.fill();
    ctx.fillStyle='#9b754b';ctx.fillRect(-4,4,8,15);
    ctx.fillStyle='#d7bd8c';ctx.fillRect(-5,4,10,3);
    ctx.restore();
    ctx.fillStyle=knifeSelected?'#ffe49a':'#e7f2d5';ctx.font='9px monospace';ctx.fillText(knifeSelected?'KNIFE':'FIREARM',ix+4,iy+53);ctx.fillStyle='#fff';ctx.font='9px monospace';ctx.fillText('1 / 2',ix+15,iy+44);
    ctx.restore();
  }
  // Minimap legend
  ctx.font='10px monospace';ctx.fillStyle='#ffe49a';ctx.fillText('YOU',mx,my+mm+17);
  ctx.fillStyle='#ff625d';ctx.fillText('ENEMIES',mx+35,my+mm+17);
  ctx.fillStyle='#ffad42';ctx.fillText('BOSS',mx+99,my+mm+17);
  ctx.restore();
  if(mode==='BATTLE ROYALE'&&Math.hypot(player.x-brZoneCenter.x,player.y-brZoneCenter.y)>brZoneRadius){ctx.fillStyle='#ff6a58';ctx.font='bold 15px monospace';ctx.fillText('OUTSIDE SAFE ZONE!',340,38)}
  if(mode==='DEFENSE'){ctx.fillStyle='#c7a75e';ctx.fillRect(360,345,180,35);ctx.fillStyle='#fff';ctx.font='12px monospace';ctx.fillText('YOUR BASE',414,367)}
  drawCinematicHud(now);
}
function finishGameOver(reason){
  if(!playing)return;
  playing=false;paused=false;mouseHeld=false;waveBreakUntil=0;reloadUntil=0;keys={};
  $('retryGame').textContent=mode==='DUEL'?'REMATCH ↻':'TRY AGAIN ↻';
  $('gameOverReason').textContent=reason;
  $('gameOverWave').textContent=level;
  $('gameOverCredits').textContent=coins;
  $('gameOverMode').textContent=mode;
  show('gameover');
  $('gameover').style.display='flex';
  say('GAME OVER — RETURN TO LOBBY WHEN READY');
}
function showInterstitialAd(onDone, placementName='match-start'){
  const overlay=$('waveAd');
  if(!overlay){if(typeof onDone==='function')onDone();return}
  if(adPlaying)return;
  adPlaying=true;
  if(interstitialTimer){clearTimeout(interstitialTimer);interstitialTimer=null}
  if(interstitialCountdownTimer){clearInterval(interstitialCountdownTimer);interstitialCountdownTimer=null}
  overlay.innerHTML=[
    '<div class="wave-ad-card if-promo-card if-planalto-card">',
      '<div class="if-promo-topline"><span>IRON FRONT / SPONSORED</span><span>PUBLICIDADE</span></div>',
      '<div id="planaltoAdFrame" style="position:relative;width:100%;height:clamp(200px,34vh,340px);min-height:180px;overflow:hidden;background:linear-gradient(180deg,#91b4c1 0%,#d6d7c7 58%,#425c53 59%,#172521 100%);border:1px solid #71827a;border-radius:7px;margin:18px 0">',
        '<div id="planaltoAdFallback" role="img" aria-label="Imagem promocional da Planalto Transporte" style="position:absolute;inset:0;z-index:1;transition:opacity .25s">',
          '<svg viewBox="0 0 800 340" width="100%" height="100%" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">',
            '<defs><linearGradient id="ifAdSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#78a5b8"/><stop offset="1" stop-color="#e2dfc5"/></linearGradient><linearGradient id="ifAdBus" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f4f0df"/><stop offset="1" stop-color="#b9c8c3"/></linearGradient></defs>',
            '<rect width="800" height="340" fill="url(#ifAdSky)"/>',
            '<circle cx="650" cy="72" r="42" fill="#f6dda0" opacity=".9"/>',
            '<path d="M0 190 L130 104 L245 190 L360 120 L500 205 L620 132 L800 205 L800 340 L0 340Z" fill="#657f72"/>',
            '<path d="M0 220 Q170 185 325 225 T800 210 L800 340 L0 340Z" fill="#344e43"/>',
            '<path d="M0 300 L800 265 L800 340 L0 340Z" fill="#303b3a"/>',
            '<path d="M0 316 L800 282" stroke="#e8d8a4" stroke-width="5" stroke-dasharray="34 28" opacity=".85"/>',
            '<g transform="translate(155 115)">',
              '<rect x="0" y="20" width="505" height="138" rx="22" fill="#172b32" opacity=".28"/>',
              '<rect x="8" y="0" width="490" height="142" rx="21" fill="url(#ifAdBus)" stroke="#42565a" stroke-width="6"/>',
              '<path d="M28 25 Q28 13 43 13 H454 Q479 13 479 36 V77 H28Z" fill="#24434d"/>',
              '<g fill="#9fc2c8"><rect x="42" y="25" width="80" height="42" rx="5"/><rect x="133" y="25" width="80" height="42" rx="5"/><rect x="224" y="25" width="80" height="42" rx="5"/><rect x="315" y="25" width="80" height="42" rx="5"/><rect x="406" y="25" width="58" height="42" rx="5"/></g>',
              '<path d="M15 94 H490" stroke="#bd8c3d" stroke-width="9"/>',
              '<text x="254" y="119" text-anchor="middle" fill="#20343a" font-family="Arial,sans-serif" font-size="23" font-weight="700" letter-spacing="3">PLANALTO TRANSPORTE</text>',
              '<circle cx="105" cy="143" r="25" fill="#172226" stroke="#b8bcb6" stroke-width="6"/><circle cx="105" cy="143" r="9" fill="#9da9a5"/>',
              '<circle cx="404" cy="143" r="25" fill="#172226" stroke="#b8bcb6" stroke-width="6"/><circle cx="404" cy="143" r="9" fill="#9da9a5"/>',
            '</g>',
            '<text x="28" y="42" fill="#173139" font-family="Arial,sans-serif" font-size="16" font-weight="700" letter-spacing="4">CONECTANDO DESTINOS</text>',
          '</svg>',
        '</div>',
        '<video id="planaltoAdVideo" playsinline autoplay muted loop preload="auto" disablepictureinpicture controlslist="nodownload noplaybackrate nofullscreen" aria-label="Anúncio da Planalto Transporte" style="position:absolute;inset:0;z-index:2;display:block;width:100%;height:100%;max-height:none;object-fit:contain;background:transparent;border:0;border-radius:0;opacity:0;transition:opacity .25s">',
          '<source src="./planalto-ad.mp4" type="video/mp4">',
          'Seu navegador não conseguiu carregar o vídeo do anúncio.',
        '</video>',
      '</div>',
      '<p class="eyebrow">PLANALTO TRANSPORTE</p>',
      '<h2>SEU DESTINO COMEÇA AQUI</h2>',
      '<p class="if-promo-copy">Planalto Transporte — conectando destinos, levando você mais longe.</p>',
      '<p id="interstitialCountdown" class="wave-ad-countdown">ANÚNCIO TERMINA EM 30 SEGUNDOS</p>',
      '<p id="interstitialVideoStatus" class="ad-submessage" aria-live="polite">PUBLICIDADE PLANALTO TRANSPORTE</p>',
    '</div>'
  ].join('');
  overlay.classList.remove('hidden');
  overlay.setAttribute('aria-label','Anúncio patrocinado da Planalto Transporte');
  const video=$('planaltoAdVideo');
  const fallback=$('planaltoAdFallback');
  const label=$('interstitialCountdown');
  const status=$('interstitialVideoStatus');
  const deadline=Date.now()+30000;
  let finished=false;
  const finish=()=>{
    if(finished)return;
    finished=true;
    adPlaying=false;
    if(interstitialTimer){clearTimeout(interstitialTimer);interstitialTimer=null}
    if(interstitialCountdownTimer){clearInterval(interstitialCountdownTimer);interstitialCountdownTimer=null}
    if(video){video.pause();video.removeAttribute('src');video.querySelectorAll('source').forEach(source=>source.remove());video.load()}
    overlay.classList.add('hidden');
    if(typeof onDone==='function')onDone();
  };
  if(video){
    video.addEventListener('playing',()=>{
      video.style.opacity='1';
      if(fallback)fallback.style.opacity='0';
      if(status)status.textContent='';
    },{once:true});
    video.addEventListener('error',()=>{
      video.style.display='none';
      if(fallback)fallback.style.opacity='1';
      if(status)status.textContent='VÍDEO ORIGINAL NÃO ENCONTRADO NO PROJETO. EXIBINDO A PEÇA PROMOCIONAL DE RESERVA.';
    },{once:true});
    const playAttempt=video.play();
    if(playAttempt&&typeof playAttempt.catch==='function'){
      playAttempt.catch(()=>{
        if(status)status.textContent='VÍDEO INDISPONÍVEL OU BLOQUEADO. EXIBINDO A PEÇA PROMOCIONAL DE RESERVA.';
      });
    }
    overlay.addEventListener('click',()=>{
      if(video.paused&&video.style.display!=='none')video.play().catch(()=>{});
    },{once:true});
  }
  let remaining=30;
  interstitialCountdownTimer=setInterval(()=>{
    remaining=Math.max(0,Math.ceil((deadline-Date.now())/1000));
    if(label)label.textContent=remaining>0?'ANÚNCIO TERMINA EM '+remaining+' SEGUNDO'+(remaining===1?'':'S'):'ANÚNCIO CONCLUÍDO';
    if(remaining===0){
      clearInterval(interstitialCountdownTimer);
      interstitialCountdownTimer=null;
      interstitialTimer=setTimeout(finish,250);
    }
  },200);
  interstitialTimer=setTimeout(finish,30200);
}
let knifeSelected=false,knifeLastHit=0;
function useKnifeTool(){
  if(!playing||paused||!knifeSelected)return;
  let nearest=-1,best=3.5;
  brLoot.forEach((item,i)=>{const d=Math.hypot(player.x-item.x,player.y-item.y);if(d<best){best=d;nearest=i}});
  if(nearest<0){say('KNIFE EQUIPPED — NO SUPPLY CLOSE BY. FIND A DROP AND PRESS E');return}
  const item=brLoot[nearest];
  if(item.type==='weapon'){if(!owned.includes('AK-47')){owned.push('AK-47');weapon='AK-47';ammo=gun().clip;say('SUPPLY OPENED: AK-47 EQUIPPED')}else{reserve+=45;say('SUPPLY OPENED: +45 AMMO')}}
  else if(item.type==='armor'){armor=Math.max(armor,30);say('SUPPLY OPENED: REINFORCED ARMOR')}
  else if(item.type==='med'){hp=Math.min(100,hp+35);say('SUPPLY OPENED: +35 HP')}
  else{reserve+=35;say('SUPPLY OPENED: +35 AMMO')}
  brLoot.splice(nearest,1);
}
function nearestStoryVehicle(maxDistance=3.6){
  let nearest=null,best=maxDistance;
  storyVehicles.forEach(vehicle=>{
    if(vehicle.isTraffic)return;
    const d=Math.hypot(player.x-vehicle.group.position.x,player.y-vehicle.group.position.z);
    if(d<best){best=d;nearest=vehicle;}
  });
  return nearest;
}
function updateStoryVehicleHint(){
  const near=nearestStoryVehicle(3.5),now=performance.now();
  if(near&&now-storyVehicleHintAt>3500){
    say('PRESS F TO ENTER VEHICLE · W/A/S/D TO DRIVE');
    storyVehicleHintAt=now;
  }
}
function toggleStoryVehicle(){
  if(!playing||paused||mode!=='STORY')return;
  if(activeStoryVehicle){
    const offsets=[0,Math.PI/2,-Math.PI/2,Math.PI];
    let exit=null;
    for(const offset of offsets){
      const a=player.a+offset,x=player.x+Math.cos(a)*1.25,y=player.y+Math.sin(a)*1.25;
      if(free(x,y,.24)){exit={x,y};break;}
    }
    if(!exit){say('NO SAFE SPACE TO EXIT — MOVE THE CAR FIRST');return;}
    activeStoryVehicle.speed=0;
    activeStoryVehicle=null;
    player.x=exit.x;player.y=exit.y;
    say('VEHICLE LEFT · EXPLORE ON FOOT');
    return;
  }
  const vehicle=nearestStoryVehicle(3.8);
  if(!vehicle){say('NO VEHICLE NEARBY — WALK TO A PARKED CITY CAR');return;}
  activeStoryVehicle=vehicle;
  vehicle.speed=0;
  player.x=vehicle.group.position.x;player.y=vehicle.group.position.z;
  player.a=-vehicle.group.rotation.y-Math.PI/2;
  say('DRIVING · W/S ACCELERATE / REVERSE · A/D STEER · SHIFT BOOST · F EXIT');
}
function updateStoryVehicle(dt){
  const vehicle=activeStoryVehicle;
  if(!vehicle)return;
  const throttle=(keys.w||keys.arrowup?1:0)-(keys.s||keys.arrowdown?1:0);
  const steering=(keys.d?1:0)-(keys.a?1:0);
  if(throttle)vehicle.speed+=throttle*(throttle>0?9:12)*dt;
  else vehicle.speed*=Math.exp(-1.55*dt);
  const limit=keys.shift?19:14;
  vehicle.speed=Math.max(-5.5,Math.min(limit,vehicle.speed));
  if(Math.abs(vehicle.speed)>.12){
    player.a+=steering*1.2*Math.min(1,Math.abs(vehicle.speed)/4)*Math.sign(vehicle.speed)*dt;
  }
  const nx=player.x+Math.cos(player.a)*vehicle.speed*dt;
  const ny=player.y+Math.sin(player.a)*vehicle.speed*dt;
  const clearMap=free(nx,ny,.48);
  const clearCars=storyVehicles.every(other=>other===vehicle||Math.hypot(nx-other.group.position.x,ny-other.group.position.z)>2.4);
  if(clearMap&&clearCars){player.x=nx;player.y=ny;}
  else vehicle.speed=0;
  vehicle.group.position.set(player.x,.04,player.y);
  vehicle.group.rotation.y=-player.a-Math.PI/2;
  vehicle.wheels.forEach(wheel=>{wheel.rotation.x+=vehicle.speed*dt*2.2;});
}
function update(dt){if(mode==='STORY'){updateStoryPopulation(dt);updateStoryActivities(performance.now())}if(mode==='STORY'&&activeStoryVehicle){updateStoryVehicle(dt)}else{let speed=(mode==='BATTLE ROYALE'?3.8:2.8)*dt*(keys.shift?1.5:1)*(equippedPower==='OVERDRIVE'?1.22:1)*(knifeSelected&&equippedStoreKnife==='CARBON'&&performance.now()<knifePowerUntil?1.6:1),f=(keys.w?1:0)-(keys.s?1:0),s=(keys.d?1:0)-(keys.a?1:0);if(keys.arrowleft)player.a-=2.4*dt;if(keys.arrowright)player.a+=2.4*dt;let dx=(Math.cos(player.a)*f-Math.sin(player.a)*s)*speed,dy=(Math.sin(player.a)*f+Math.cos(player.a)*s)*speed;if(free(player.x+dx,player.y))player.x+=dx;if(free(player.x,player.y+dy))player.y+=dy;}if(mode==='STORY'&&!activeStoryVehicle)updateStoryVehicleHint();enemies.forEach(e=>{const now=performance.now();let dx=player.x-e.x,dy=player.y-e.y,d=Math.hypot(dx,dy);const stopped=now<(e.stasisUntil||0),slow=now<gravityUntil?.28:1;if(!stopped&&d>.75&&!blocked(e.x,e.y,player.x,player.y)){let step=e.speed*slow*dt,nx=e.x+dx/d*step,ny=e.y+dy/d*step;if(free(nx,e.y,.14))e.x=nx;if(free(e.x,ny,.14))e.y=ny}if(!adminGodModeEnabled&&!stopped&&now>=phaseUntil&&d<.8&&Math.random()<dt*.7){let damage=Math.max(1,5*playerDamageMultiplier());if(mode==='DEFENSE')baseHp-=damage;else hp-=damage}if(!stopped&&now>=empUntil&&d<11&&d>.9&&now>=e.nextShot&&!blocked(e.x,e.y,player.x,player.y)){const a=Math.atan2(player.y-e.y,player.x-e.x);enemyBolts.push({x:e.x,y:e.y,vx:Math.cos(a)*5.2,vy:Math.sin(a)*5.2,life:2.5});e.nextShot=now+(e.boss?1250:2050)+Math.random()*650}});enemyBolts=enemyBolts.filter(b=>{b.x+=b.vx*dt;b.y+=b.vy*dt;b.life-=dt;if(wall(b.x,b.y)||b.life<=0)return false;if(Math.hypot(b.x-player.x,b.y-player.y)<.25){if(!adminGodModeEnabled&&performance.now()>=phaseUntil){const damage=Math.max(2,8*playerDamageMultiplier());if(mode==='DEFENSE')baseHp-=damage;else hp-=damage;}return false}return true});if(mode==='BATTLE ROYALE'){
  const elapsed=Math.max(0,(performance.now()-brStartedAt)/1000);
  brZoneRadius=Math.max(3.1,10.8-Math.max(0,elapsed-8)*.12);
  const outside=Math.hypot(player.x-brZoneCenter.x,player.y-brZoneCenter.y)>brZoneRadius;
  if(outside&&performance.now()-brLastZoneTick>=1000){if(!adminGodModeEnabled&&performance.now()>=phaseUntil)hp=Math.max(0,hp-8);brLastZoneTick=performance.now();say(performance.now()<phaseUntil?'PHASE SHIELD BLOCKED ZONE DAMAGE':'ZONE DAMAGE! YOU ARE OUTSIDE — RETURN TO THE SAFE CIRCLE!');}
  const nearDrop=brLoot.some(item=>Math.hypot(player.x-item.x,player.y-item.y)<2.1);
  if(nearDrop&&knifeSelected)say('SUPPLY NEARBY — PRESS E TO COLLECT');
  if(performance.now()>brDropUntil&&brDropUntil&&performance.now()-brDropUntil<80)say('LANDED — FIND LOOT AND STAY INSIDE THE SAFE ZONE');
}
if(!activeStoryVehicle&&(keys.w||keys.s||keys.a||keys.d))footstepPhase+=dt*12;cameraKick=Math.max(0,cameraKick-dt*2.8);if(hp<=0||baseHp<=0){finishGameOver(hp<=0?'PLAYER DOWN':'BASE DESTROYED')}}
function loop(now){if(!playing||paused||adPlaying)return;finishReload(now);let dt=Math.min(.04,(now-last)/1000||.016);last=now;if(mouseHeld&&(weapon==='MACHINE GUN'||equippedPower==='RAPID'))fire();update(dt);
if(mode==='DUEL'&&onlineReady&&now-lastNetSend>50){sendNet({type:'state',x:player.x,y:player.y,a:player.a,hp});lastNetSend=now}
else if(mode==='5V5'&&onlineReady&&now-lastNetSend>50){const me=teamPlayers[myPlayerId];if(me){me.x=player.x;me.y=player.y;me.a=player.a;if(onlineRole==='host')teamBroadcast({type:'teamState',player:me});else sendNet({type:'state',x:player.x,y:player.y,a:player.a})}lastNetSend=now}
advanceWave(now);render();hud();requestAnimationFrame(loop)}

/* Reliable menu/admin event binding patch */
function bindIronFrontMenuAndAdmin(){
  const modeButtons=[...document.querySelectorAll('#menu button[data-mode]')];
  modeButtons.forEach(btn=>{
    btn.type='button';
    btn.onclick=function(ev){
      ev.preventDefault();
      mode=String(btn.dataset.mode||'ATTACK').toUpperCase();
      modeButtons.forEach(x=>x.classList.toggle('selected',x===btn));
      const storyPanel=$('storyControls');
      if(storyPanel)storyPanel.classList.toggle('hidden',mode!=='STORY');
      if(mode==='STORY'&&typeof refreshStoryPanel==='function')refreshStoryPanel();
      const deploy=$('play');if(deploy)deploy.textContent=mode==='STORY'?'ENTER OPEN CITY →':'DEPLOY →';
      say(mode==='STORY'?'STORY MODE SELECTED · 3D OPEN CITY READY':'SELECTED OPERATION: '+mode);
    };
  });
  const click=(id,fn)=>{const el=$(id);if(el)el.onclick=function(e){e.preventDefault();try{fn()}catch(err){const st=$('adminStatus');if(st)st.textContent='ADMIN ERROR: '+err.message;console.error(err)}}};
  click('adminBack',()=>show('menu'));
  click('adminUnlockAll',()=>{window.ironFrontAdminApi.grantAllPowers();if($('adminStatus'))$('adminStatus').textContent='ALL ITEMS, POWERS AND CREDITS UNLOCKED.';});
  click('adminAddCredits',()=>{window.ironFrontAdminApi.addCredits(1000000);if($('adminStatus'))$('adminStatus').textContent='+1,000,000 CREDITS ADDED.';});
  click('adminRecovery',()=>{window.ironFrontAdminApi.recover();if($('adminStatus'))$('adminStatus').textContent='PLAYER, BASE, ARMOR AND AMMO RESTORED.';});
  click('adminGodMode',()=>{const on=!adminGodModeEnabled;window.ironFrontAdminApi.setGodMode(on);const b=$('adminGodMode');if(b)b.textContent='INVULNERABILITY: '+(on?'ON':'OFF');if($('adminStatus'))$('adminStatus').textContent='INVULNERABILITY '+(on?'ENABLED':'DISABLED')+' (LOCAL MATCH).';});
  click('adminEquipPower',()=>{const p=$('adminPowerSelect')?.value||'AEGIS';const ok=window.ironFrontAdminApi.equipPower(p);if($('adminStatus'))$('adminStatus').textContent=ok?p+' EQUIPPED. PRESS Q OR USE POWER DURING A MATCH.':'POWER COULD NOT BE EQUIPPED.';});
  const refresh=(announce=true)=>{
    const state=window.ironFrontAdminApi.getModerationState();
    const sel=$('adminModerationPlayerSelect'),live=$('adminConnectedPlayers');
    if(sel){
      sel.replaceChildren();
      const placeholder=document.createElement('option');placeholder.value='';
      placeholder.textContent=state.players.length?'SELECT A PLAYER':'NO CONNECTED PLAYERS FOUND';sel.append(placeholder);
      state.players.forEach(p=>{const o=document.createElement('option');o.value=p.peerId;o.textContent=(p.name||'PLAYER')+' — '+p.peerId;sel.append(o)});
    }
    if(live){
      live.replaceChildren();
      if(!state.players.length)live.textContent=state.isHost?'NO PLAYERS CONNECTED TO THIS ROOM YET.':'CREATE A ROOM HERE TO MODERATE ITS PLAYERS.';
      else state.players.forEach(p=>{
        const card=document.createElement('article');card.className='admin-tool';card.style.marginTop='8px';
        const name=document.createElement('b');name.textContent=p.name||'PLAYER';
        const idText=document.createElement('p');idText.className='muted';idText.textContent='PEER ID: '+p.peerId;
        const button=document.createElement('button');button.type='button';button.className='primary';button.textContent='BAN '+(p.name||'PLAYER');button.disabled=!state.isHost;
        button.addEventListener('click',()=>{const result=window.ironFrontAdminApi.banPlayer(p.peerId);refresh(false);if($('adminStatus'))$('adminStatus').textContent=result.message});
        card.append(name,idText,button);live.append(card);
      });
    }
    if($('adminModerationList'))$('adminModerationList').textContent='HOST: '+(state.isHost?'YES':'NO')+'\nCONNECTED PLAYERS: '+state.players.length+'\nBANNED IDS: '+(state.banned.length?state.banned.join(', '):'NONE');
    if(announce&&$('adminStatus'))$('adminStatus').textContent=state.isHost?'PLAYER LIST UPDATED. SELECT BAN TO REMOVE A PLAYER.':'ONLY THIS ROOM HOST CAN BAN PLAYERS.';
    return state;
  };
  window.ironFrontRefreshRoomPlayers=refresh;
  window.setInterval(()=>{const panel=$('admin');if(panel&&!panel.classList.contains('hidden')&&window.ironFrontAdminUnlocked)refresh(false)},1200);
  click('adminRefreshPlayers',refresh);
  click('adminBanSelected',()=>{const id=$('adminModerationPlayerSelect')?.value;if(!id){if($('adminStatus'))$('adminStatus').textContent='SELECT A CONNECTED PLAYER FIRST.';return}const r=window.ironFrontAdminApi.banPlayer(id);refresh(false);if($('adminStatus'))$('adminStatus').textContent=r.message;});
  click('adminBanManual',()=>{const input=$('adminBanPeerId'),r=window.ironFrontAdminApi.banPlayer(input?.value);refresh(false);if($('adminStatus'))$('adminStatus').textContent=r.message;if(r.ok&&input)input.value='';});
  click('adminQuickBanButton',()=>{const input=$('adminQuickBanPeerId'),r=window.ironFrontAdminApi.banPlayer(input?.value);refresh(false);if($('adminStatus'))$('adminStatus').textContent=r.message;if(r.ok&&input)input.value='';});
  click('adminUnbanManual',()=>{const input=$('adminUnbanPeerId'),r=window.ironFrontAdminApi.unbanPlayer(input?.value);if($('adminStatus'))$('adminStatus').textContent=r.message;if(r.ok&&input)input.value='';refresh();});
  click('adminLogout',()=>{window.ironFrontGuestAdminMode=false;window.ironFrontAdminUnlocked=false;show('menu');if($('adminLoginBox'))$('adminLoginBox').classList.remove('hidden');if($('adminControls'))$('adminControls').classList.add('hidden');});
  const openAdmin=()=>{
    show('admin');
    const loginBox=$('adminLoginBox'),controls=$('adminControls');
    if(window.ironFrontAdminUnlocked){
      if(loginBox)loginBox.classList.add('hidden');
      if(controls)controls.classList.remove('hidden');
    }else{
      if(loginBox)loginBox.classList.remove('hidden');
      if(controls)controls.classList.add('hidden');
      const field=$('adminPassword');if(field){field.value='';field.focus();}
      const status=$('adminLoginStatus');if(status)status.textContent='ENTER ADMIN PASSWORD TO CONTINUE.';
    }
  };
  const adminForm=$('adminLoginForm');
  if(adminForm)adminForm.addEventListener('submit',async function(e){
    e.preventDefault();
    const field=$('adminPassword'),status=$('adminLoginStatus');
    const attempt=field?field.value:'';
    if(!attempt){if(status)status.textContent='PASSWORD REQUIRED.';return;}
    try{
      const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(attempt));
      const hash=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
      if(hash!=='41a698236b03374cdbd35a09c76cdea4caef37d4d202f18d3855250424ce98d0'){
        if(status)status.textContent='INCORRECT ADMIN PASSWORD.';
        if(field){field.value='';field.focus();}
        return;
      }
      window.ironFrontAdminUnlocked=true;
      window.ironFrontGuestAdminMode=true;
      window.ironFrontLoginComplete=true;
      if($('adminLoginBox'))$('adminLoginBox').classList.add('hidden');
      if($('adminControls'))$('adminControls').classList.remove('hidden');
      const adminStatus=$('adminStatus');
      if(adminStatus)adminStatus.textContent='ADMIN SESSION ACTIVE — LOCAL GAME TOOLS ONLY. ONLINE MODERATION REQUIRES SERVER AUTHORIZATION.';
    }catch(err){if(status)status.textContent='PASSWORD CHECK UNAVAILABLE. USE A MODERN BROWSER.';}
  });
  window.ironFrontOpenAdmin=openAdmin;click('adminButton',openAdmin);click('adminHeaderButton',openAdmin);
}
bindIronFrontMenuAndAdmin();


/* Capture-phase control fallback: protects critical UI from conflicting listeners */
document.addEventListener('click',function(event){
 const button=event.target&&event.target.closest&&event.target.closest('button');
 if(!button)return;
 const id=button.id,modeValue=button.getAttribute('data-mode');
 if(modeValue!==null){
   event.preventDefault();event.stopImmediatePropagation();
   mode=String(modeValue).toUpperCase();
   document.querySelectorAll('#menu [data-mode]').forEach(b=>b.classList.toggle('selected',b===button));
   const storyPanel=document.getElementById('storyControls');
   if(storyPanel)storyPanel.classList.toggle('hidden',mode!=='STORY');
   if(mode==='STORY'&&typeof refreshStoryPanel==='function')refreshStoryPanel();
   say(mode==='STORY'?'STORY MODE SELECTED · CAMPAIGN MISSIONS READY':'SELECTED OPERATION: '+mode);
   return;
 }
 const handlers={
  play:function(){if(mode==='DUEL'){show('online');onlineStatus('CREATE A ROOM OR JOIN WITH A CODE')}else start()},
  adminBack:function(){window.ironFrontGuestAdminMode=true;window.ironFrontLoginComplete=true;show('menu')},
  adminUnlockAll:function(){window.ironFrontAdminApi.grantAllPowers();$('adminStatus').textContent='ALL ITEMS AND POWERS UNLOCKED.'},
  adminAddCredits:function(){window.ironFrontAdminApi.addCredits(1000000);$('adminStatus').textContent='1,000,000 CREDITS ADDED.'},
  adminRecovery:function(){window.ironFrontAdminApi.recover();$('adminStatus').textContent='PLAYER RECOVERED.'},
  adminGodMode:function(){adminGodModeEnabled=!adminGodModeEnabled;window.ironFrontAdminApi.setGodMode(adminGodModeEnabled);button.textContent='INVULNERABILITY: '+(adminGodModeEnabled?'ON':'OFF');$('adminStatus').textContent='INVULNERABILITY '+(adminGodModeEnabled?'ON':'OFF')},
  adminEquipPower:function(){const p=$('adminPowerSelect').value;if(window.ironFrontAdminApi.equipPower(p))$('adminStatus').textContent=p+' EQUIPPED. USE Q IN MATCH.'},
  adminRefreshPlayers:function(){if(window.ironFrontRefreshRoomPlayers)window.ironFrontRefreshRoomPlayers(true)},
  adminBanSelected:function(){const f=$('adminModerationPlayerSelect');if(!f||!f.value){$('adminStatus').textContent='SELECT A CONNECTED PLAYER FIRST.';return}const r=window.ironFrontAdminApi.banPlayer(f.value);if(window.ironFrontRefreshRoomPlayers)window.ironFrontRefreshRoomPlayers(false);$('adminStatus').textContent=r.message},
  adminBanManual:function(){const f=$('adminBanPeerId'),r=window.ironFrontAdminApi.banPlayer(f&&f.value);if(window.ironFrontRefreshRoomPlayers)window.ironFrontRefreshRoomPlayers(false);$('adminStatus').textContent=r.message;if(r.ok&&f)f.value='';},
  adminUnbanManual:function(){const f=$('adminUnbanPeerId'),r=window.ironFrontAdminApi.unbanPlayer(f&&f.value);if(window.ironFrontRefreshRoomPlayers)window.ironFrontRefreshRoomPlayers(false);$('adminStatus').textContent=r.message;if(r.ok&&f)f.value='';},
  adminQuickBanButton:function(){const f=$('adminQuickBanPeerId'),r=window.ironFrontAdminApi.banPlayer(f&&f.value);if(window.ironFrontRefreshRoomPlayers)window.ironFrontRefreshRoomPlayers(false);$('adminStatus').textContent=r.message;if(r.ok&&f)f.value='';},
  adminLogout:function(){window.ironFrontAdminUnlocked=false;show('menu');$('adminLoginBox').classList.remove('hidden');$('adminControls').classList.add('hidden')}
 };
 if(!handlers[id])return;
 event.preventDefault();event.stopImmediatePropagation();
 try{handlers[id]()}catch(err){const status=$('adminStatus')||$('message');if(status)status.textContent='CONTROL ERROR: '+err.message;console.error(err)}
},true);

hud();
ensureWaveAdMarkup();
})();