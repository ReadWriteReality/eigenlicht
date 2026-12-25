// math.mjs: the film's spoken language, set in type. TeX -> inline SVG (MathJax), one small JSON file.
import { mathjax } from 'mathjax-full/js/mathjax.js'; import { TeX } from 'mathjax-full/js/input/tex.js'; import { SVG } from 'mathjax-full/js/output/svg.js'; import { liteAdaptor } from 'mathjax-full/js/adaptors/liteAdaptor.js'; import { RegisterHTMLHandler } from 'mathjax-full/js/handlers/html.js'; import { AllPackages } from 'mathjax-full/js/input/tex/AllPackages.js'; import { writeFileSync } from 'node:fs';
const ad = liteAdaptor(); RegisterHTMLHandler(ad); const doc = mathjax.document('', { InputJax: new TeX({ packages: AllPackages }), OutputJax: new SVG({ fontCache: 'none' }) });
const T = {
  one: String.raw`I_0=\delta_p`,
  rgb: String.raw`\delta_p=\class{r}{r}+\class{g}{g}+\class{b}{b}`,
  join: String.raw`F=F_2+T_2F_1\qquad B=B_1+T_1B_2\qquad T=T_1T_2`,
  pairs: String.raw`\Phi=\frac{\partial E}{\partial\eta}\qquad 512^2\times512^2=68\,719\,476\,736`,
  flat: String.raw`z=0`,
  depth: String.raw`(x,\,y)\;\mapsto\;(x,\,y,\,z)`,
  modes: String.raw`x(t)=\bar x+\sum_{j=1}^{8}w_j(t)\,b_j`,
  rule: String.raw`I\;\leftarrow\;A\,I`,
  loop: String.raw`I_{k+1}=\frac{A\,I_k}{\lVert A\,I_k\rVert}`,
  eigen: String.raw`A\,I=\lambda\,I`,
  any: String.raw`\lim_{k\to\infty}\frac{A^k\delta_p}{\lVert A^k\delta_p\rVert}=I\quad\text{for every }p`,
  surface: String.raw`L(x)=\frac{\varrho}{\pi}\int I(p)\,\frac{\cos\theta_x\cos\theta_p}{r^2}\,V\,dp`,
  mirror: String.raw`r=d-2\,(d\cdot n)\,n`,
  crop: String.raw`I(2^{-k}p)`,
  numbers: String.raw`I\in\mathbb{R}^{432\times540\times3}`,
};
const out = {}; for (const [k, t] of Object.entries(T)) { const n = doc.convert(t, { display: true }); let s = ad.innerHTML(n); s = s.replace(/ data-mml-node="[^"]*"| data-c="[^"]*"| data-latex="[^"]*"| data-semantic[^=]*="[^"]*"| role="img"| focusable="false"| aria-hidden="true"/g, '').replace(/<style>.*?<\/style>/gs, ''); out[k] = { tex: t, svg: s }; }
writeFileSync(new URL('../src/math.json', import.meta.url), JSON.stringify(out)); console.log(Object.entries(out).map(([k, v]) => k + ' ' + v.svg.length).join(', '));
