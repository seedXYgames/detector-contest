const {createServer}=require('vite'),fs=require('node:fs');
const {chromium}=require('playwright');
(async()=>{
 const server=await createServer({configFile:false,server:{host:'127.0.0.1',port:18144}});
 await server.listen();
 const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 try{
   const page=await browser.newPage();
   page.on('pageerror',console.error);
   await page.goto(server.resolvedUrls.local[0]+'scripts/portraits.ts');
   await page.evaluate(()=>import('/scripts/portraits.ts'));
   if(!process.argv.includes("--gear"))for(const key of await page.evaluate(()=>window.keys)){
     const uri=await page.evaluate(k=>window.portrait(k),key);
     fs.writeFileSync('public/relics/'+key+'.webp',Buffer.from(uri.split(',')[1],'base64'));console.log(key);
   }
   for(const key of await page.evaluate(()=>window.gear)){
     const uri=await page.evaluate(k=>window.tool(k),key);
     fs.writeFileSync('public/relics/'+key+'.webp',Buffer.from(uri.split(',')[1],'base64'));
   }
   if(process.env.LINEUP)fs.writeFileSync(process.env.LINEUP,Buffer.from((await page.evaluate(()=>window.lineup())).split(',')[1],'base64'));
 }finally{await browser.close();await server.close()}
})()
