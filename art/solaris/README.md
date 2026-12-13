# Solaris em Blender

Abre [Solaris.blend](Solaris.blend) no Blender 5.2. A câmara ortográfica enquadra a moldura. As oito peças ficam nove unidades acima no eixo Y, organizadas em duas filas de quatro. Usa a vista de topo e a opção de enquadrar todos os objetos para veres o conjunto.

O script [build.py](build.py) recria os modelos, os materiais, a iluminação e a câmara. Renderiza as peças e a moldura com fundo transparente no Cycles. Guarda as alterações manuais ao ficheiro Blender com outro nome antes de gerar a cena de novo.

A partir da raiz do projeto, com Blender e cwebp disponíveis no terminal, executa

```sh
blender -b --python-exit-code 1 --python art/solaris/build.py
cwebp -q 94 art/solaris/jewels.png -o public/assets/solaris/jewels.webp
cwebp -q 94 art/solaris/frame.png -o public/assets/solaris/frame.webp
```

O cenário [sky.webp](../../public/assets/solaris/sky.webp) é uma ilustração gerada separadamente. A aplicação usa os renders WebP e anima as peças no navegador. A ordem das peças na imagem segue a lista de símbolos em [solaris.js](../../public/solaris.js). O navegador reproduz a sequência de grelhas verificada para cada ronda em [solaris.jsx](../../frontend/solaris.jsx).
