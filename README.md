# Mirante Arquitetura: Casa Lume

Site de arquitetura com passeio 3D guiado pela rolagem.

1. **Herói:** o nome **MIRANTE** aparece gigante atrás de uma casa à beira de um lago, e o lago reflete tudo.
2. **Passeio, como uma pessoa andando:** o drone pousa no terraço e a câmera segue na altura dos olhos, com o balanço dos passos. A porta dupla de vidro abre sozinha, e o salão de verdade aparece por ela, renderizado ao vivo como um "portal". A pessoa entra sem corte e passa pelo salão e pela cozinha olhando os ambientes.
3. **Computador:** no estúdio, a pessoa puxa a cadeira ergonômica para o lado e senta. O monitor mostra a página de projetos com as fichas das casas, ela "clica" na Casa Lume e a câmera dá zoom até a tela preencher a janela. Nesse instante a página do projeto assume, e os textos entram em sequência.
4. **Prancha do projeto:** painéis diagonais com Análise, Ideia-guia, Função espacial, Interiores e Resposta ambiental. Em telas largas eles correm na horizontal; no celular, na vertical.
5. **Contato:** formulário e rodapé.

A casa, o lago, a serra e os interiores são modelados em código com [three.js](https://threejs.org). O passeio é renderizado ao vivo, na resolução real da tela (até 2×).

As fotos da página do projeto e da prancha ficam em `assets/renders/`. Elas foram pré-renderizadas a partir do mesmo modelo 3D, com qualidade de render final: supersampling 2×, sombras suaves e oclusão de ambiente.

## Ver localmente

O site usa módulos ES, então precisa de um servidor (abrir o `index.html` direto do disco não funciona):

```bash
python3 -m http.server 8000
# abra http://localhost:8000
```

## Publicar no GitHub Pages

1. Em **Settings → Pages**, escolha a branch e a pasta `/ (root)`.
2. O site fica em `https://<usuario>.github.io/<repositorio>/`.

Qualquer hospedagem estática serve (Netlify, Vercel, Cloudflare Pages).

## Regenerar as imagens pré-renderizadas

Se mudar a casa, os materiais ou as luzes, gere as fotos de novo:

1. Abra `http://localhost:8000/tools/bake.html` com o servidor local ligado.
2. Espere a geração terminar. Leva alguns minutos.
3. Clique em cada imagem para baixar e salve em `assets/renders/` com o mesmo nome.

Os enquadramentos estão em `SHOTS`, em `assets/js/world/renders.js`, e os tamanhos estão em `JOBS`, em `tools/bake.js`.

## Estrutura

```
index.html                  conteúdo e textos
assets/css/style.css        visual (cores e fontes no topo, em :root)
assets/js/main.js           carrega a cena, gera as imagens e controla o passeio
assets/js/ui.js             textos sobre a cena, transição do notebook, formulário
assets/js/board.js          gráficos e rolagem horizontal da prancha
assets/js/world/exterior.js casa, lago, serra, floresta e o letreiro gigante
assets/js/world/interior.js salão, cozinha, estúdio e notebook
assets/js/world/tour.js     roteiro da câmera (pontos-chave por progresso da rolagem)
assets/js/world/renders.js  fotos geradas a partir da cena e desenho isométrico
assets/js/world/textures.js texturas desenhadas em canvas (pedra, madeira, janelas…)
assets/renders/             fotos pré-renderizadas (geradas por tools/bake.html)
tools/bake.html             gerador das fotos pré-renderizadas
```

## Personalizar

- **Nome gigante:** `wordmarkText` em `buildExterior()` (`assets/js/world/exterior.js`).
- **Textos, números e contatos:** direto no `index.html`. Os dados dos gráficos ficam em `assets/js/board.js` (`SUN` e `PROGRAM`).
- **Cores e fontes:** variáveis no topo de `assets/css/style.css`.
- **Roteiro da câmera:** a lista de pontos em `keys()`, em `assets/js/world/tour.js`. Cada ponto tem progresso `p` (0 a 1), posição, alvo e campo de visão. Pontos do interior usam `I(x, y, z)`. Os intervalos da porta e do portal ficam em `DOOR_OPEN` e `PORTAL_ON`.
- **Formulário:** é demonstrativo e não envia nada. Para receber pedidos, troque o `submit` em `assets/js/ui.js` por um `fetch` para um serviço como Formspree ou para o seu backend.

Os números do projeto (áreas, altitude, insolação etc.) são de exemplo.

## Desempenho

- A cena usa a resolução real da tela (até 2×). Se os quadros ficarem lentos, o site desliga a oclusão de ambiente e depois reduz a resolução aos poucos.
- No celular, a cena usa menos árvores e reflexo em resolução menor.
- Quando a página do projeto cobre a tela, o 3D para de renderizar.
- Sem WebGL, aparece um herói estático e a prancha continua funcionando.
