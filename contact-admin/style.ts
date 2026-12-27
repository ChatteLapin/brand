export default `
:root{--paper:#ebe8e0;--panel:#fbf8f1;--ink:#20292b;--soft:#4c5759;--line:#b9b7ae;--mark:#454a0c}
*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font:16px/1.8 "Zen Kaku Gothic New","Hiragino Sans","Noto Sans JP",system-ui,sans-serif}
main{max-width:80rem;margin:auto;padding:1.5rem clamp(1rem,3vw,2.5rem) 4rem}a{color:inherit}p{margin:0}
header{display:flex;flex-wrap:wrap;align-items:center;gap:.5rem 2.5rem;margin-bottom:1.5rem}h1{margin:0;font-size:1.75rem;line-height:1.4}h1 a,nav a,.list a{text-decoration:none}h2{margin:0;font-size:1.25rem}
nav{display:flex;gap:1.5rem}nav a{display:inline-flex;align-items:center;min-height:44px}nav [aria-current]{font-weight:700;border-bottom:3px solid var(--mark)}
.cols{display:grid;gap:2rem;grid-template-columns:minmax(0,1fr)}ul,ol{list-style:none;margin:0;padding:0}
@media(min-width:860px){.cols{grid-template-columns:minmax(0,5fr) minmax(0,6fr)}}@media(max-width:859px){.has-one>.list{display:none}}
.list a{display:block;padding:1rem 1.25rem;border-bottom:1px solid var(--line)}.list [aria-current]{background:var(--panel)}.list strong{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.empty{padding:1rem 0}
.sub,.note{display:flex;flex-wrap:wrap;gap:0 1rem;font-size:.9375rem;color:var(--soft)}.sub b{color:var(--ink)}.sub .late{color:var(--mark)}
article{background:var(--panel);padding:1.5rem;align-self:start}.talk{display:grid;gap:.75rem;margin:1.25rem 0}.talk li{padding:.75rem 1rem;border:1px solid var(--line);border-radius:4px}.talk .owner{border-color:var(--mark)}.body{white-space:pre-wrap;overflow-wrap:anywhere}
.notice{padding-left:.875rem;border-left:3px solid var(--mark);font-weight:700;margin-bottom:1rem}form,.part{margin-top:1.5rem}label{display:block;font-weight:700;margin-bottom:.5rem}textarea,select,button{font:inherit;color:inherit;border:1px solid var(--soft);border-radius:4px;background:#fffdf6;min-height:44px;padding:.5rem 1rem}textarea{display:block;width:100%;margin-bottom:.75rem}
button{cursor:pointer;background:none}.main{background:var(--ink);color:var(--panel);font-weight:700;margin-top:.75rem;padding:.625rem 1.5rem}.row{display:flex;align-items:center;gap:1rem}.row label{margin:0}
details{margin-top:2rem;border-top:1px solid var(--line);padding-top:.75rem}summary{cursor:pointer;min-height:44px}details form{margin:0}details button{margin-top:.75rem}
:focus-visible{outline:3px solid var(--mark);outline-offset:2px}`;
