import pathlib
d=pathlib.Path(__file__).parent; s=d/'src'; r=lambda n:(s/n).read_text()
html=r('index.template.html').replace('/*CSS*/',r('style.css')).replace('/*JS*/','\n'.join(r(n) for n in ['engine.js','world.js','horse.js','scenery.js','net.js','game.js','ui.js']))
(d/'dist/index.html').write_text(html.replace('<!--CONFIG-->','<script src="config.js"></script>'))
(d/'demo.html').write_text(html.replace('<!--CONFIG-->',''))
