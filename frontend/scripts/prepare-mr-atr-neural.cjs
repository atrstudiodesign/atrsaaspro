// Install just the browser artifacts, not native inference runtimes or package
// lifecycle scripts. Each tarball is versioned and hash-verified before extraction.
const fs=require("node:fs"), path=require("node:path"), os=require("node:os");
const {execFileSync}=require("node:child_process");
const {createHash}=require("node:crypto");
const root=path.resolve(__dirname,"../public/mr-atr-neural/vendor");
const dir=fs.mkdtempSync(path.join(os.tmpdir(),"atr-neural-"));
function extract(spec,expected,paths){
 const dest=fs.mkdtempSync(path.join(dir,"pkg-"));
 const [{filename}]=JSON.parse(execFileSync("npm",["pack",spec,"--json","--ignore-scripts","--registry=https://registry.npmjs.org","--pack-destination",dest],{encoding:"utf8",timeout:180000}));
 const archive=path.join(dest,filename);
 if(createHash("sha512").update(fs.readFileSync(archive)).digest("base64")!==expected)throw new Error("Neural runtime integrity check failed");
 execFileSync("tar",["-xzf",archive,"-C",dest,...paths.map(x=>"package/"+x)]);
 return path.join(dest,"package");
}
try{
 const assets=["transformers.min.js","ort-wasm-simd-threaded.jsep.mjs","ort-wasm-simd-threaded.jsep.wasm"];
 const transformers=extract("@huggingface/transformers@3.8.1","tsTk4zVjImqdqjS8/AOZg2yNLd1z9S5v+7oUPpXaasDRwEDhB+xnglK1k5cad26lL5/ZIaeREgWWy0bs9y9pPA==",["LICENSE",...assets.map(x=>"dist/"+x)]);
 const vozz=extract("@pedrobef/vozz@0.3.0","2kQUNC8wIGn8pEJi1fX0M9l+1lC9ULmTUDZ9NK6s+OIwWJ23YBQPZrJG23/9aTy1VwVX5s1TOLhxZ3UJiffT+g==",["LICENSE","src/g2p"]);
 fs.mkdirSync(root,{recursive:true});
 for(const name of assets)fs.copyFileSync(path.join(transformers,"dist",name),path.join(root,name));
 fs.cpSync(path.join(vozz,"src/g2p"),path.join(root,"g2p"),{recursive:true});
 fs.copyFileSync(path.join(transformers,"LICENSE"),path.join(root,"LICENSE-transformers.txt"));
 fs.copyFileSync(path.join(vozz,"LICENSE"),path.join(root,"LICENSE-vozz.txt"));
 console.log("Mr ATR: verified local neural runtime.");
}finally{fs.rmSync(dir,{recursive:true,force:true});}
