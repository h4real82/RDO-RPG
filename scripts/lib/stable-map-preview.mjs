/** Keep an already loaded QA scene stable while another workspace build emits HMR.
 * Actual page errors are still observed by each test; no gameplay hook changes. */
export async function stableMapPreview(page){
 const state={suppressedHotUpdates:0};
 await page.routeWebSocket(url=>url.hostname==='127.0.0.1'&&url.port==='4178',ws=>{
  const server=ws.connectToServer();
  server.onMessage(message=>{let type;try{type=JSON.parse(String(message)).type;}catch{}
   if(['update','full-reload','prune'].includes(type)){state.suppressedHotUpdates++;return;}
   ws.send(message);
  });
 });
 return state;
}
