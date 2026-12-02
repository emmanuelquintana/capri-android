# Registro de mudanças (português)

O mesmo que o CHANGELOG.md (em espanhol, o original), em português: o app mostra este quando está em português.

## 1.13.0

- **Chromebook:** a Capri se adapta às janelas e ao teclado do Chromebook.
- **Kick e TikTok no modo live, sem chave:** cole o link do seu canal da Kick ou seu @usuário do TikTok e a Capri lê o chat da sua live, como com a Twitch. Se o TikTok não responder, ela volta a ler os comentários na sua tela.
- **Menus reorganizados e busca:** no topo do app há uma busca que encontra qualquer coisa (ajustes, funções, comandos, trajes…) e leva você direto, com o cartão aberto. Os cartões de Funções e das telas longas de Ajustes agora começam recolhidos, com o nome e uma linha, para ver tudo de relance. Comandos saiu do menu de baixo (há um botão em destaque em Novidades), o player fica logo antes de Ajustes e Ajustes é sempre o último. A loja da comunidade vem primeiro em Personalizar e também em Novidades, e o tour das novidades agora mostra o scanner de segurança e a loja.
- **Scanner de segurança (Funções):** verifica seus apps e qualquer arquivo que você escolher sem pedir permissões perigosas (os bancos continuam confiando na Capri). Lê os sinais de alerta de cada app (não veio de uma loja, serviço de acessibilidade, administrador do dispositivo, lê SMS…) e, se você colar sua própria chave grátis do VirusTotal, pergunta se scanners conhecidos marcam o app ou arquivo: só a impressão digital (SHA-256) é enviada, nunca o arquivo. Não apaga nem bloqueia nada; você decide nas Configurações do Android. Não é um antivírus completo.
- Correção: escolher um arquivo para o chat e enviar uma skin usavam o mesmo código interno e podiam se confundir.
- **Entende muito melhor o que você diz:** o que seus ouvidos passivos (modelo pequeno offline) captam é transcrito de novo pelo reconhecedor de voz do celular, bem mais preciso, com o idioma fixo e seus comandos como dica; o microfone aumenta sozinho vozes baixas. Se o seu celular não permitir, funciona como antes.
- **Audição mais fina, com sua chave (opcional):** em Ajustes de voz você pode ligar para que o que você pede depois do nome dela seja escrito por um modelo Whisper na nuvem, com sua própria chave do Groq (grátis) ou da OpenAI. Só sai do celular o som desse pedido, nunca a escuta passiva, e funciona em qualquer Android. Se falhar, tudo segue como antes.
- **Comandos mal ouvidos, perdoados:** se o reconhecedor escrever «maja el volumen» ou «alo whatsapp», a Capri aproxima do comando mais parecido (hora, data, música, volume, lanterna, clima, abrir apps) quando o texto como veio não é entendido, sem mexer no que é para a IA dela.
- **Guarda-roupa renovado:** quatro roupas de Natal novas (Suéter de Natal, Rena, Papai Noel e Quebra-nozes) e filtros por categoria (Dia a dia, Anime, Fantasia, Gamer, Cyberpunk, Natal). As novidades têm uma etiqueta «Novo», e o cartão de Personalizar conta e mostra sozinho as roupas e acessórios, então tudo que entrar no guarda-roupa aparece ali.
- **Acessórios de Natal para qualquer roupa:** chifres de rena com luzes, chapéu de quebra-nozes, coroa de neve, gorro com pompom, luzes de Natal, bengala doce e presente.
- **Novos efeitos em movimento:** neve, luzes de Natal, estrelas, corações, pétalas, chuva de código e glitch. As auras agora aparecem inteiras na miniatura (saíam cortadas) e cada uma tem nome.
- **Roupas que apareciam erradas:** a Caçadora de demônios (e outras) não ficam mais com a saia cortada em um retângulo nem com um pedaço solto ao lado; as miniaturas ficam nítidas.
- **Enviar sua skin é um formulário na web:** o botão da loja e de «Crie sua própria Capri» abre a página para mandar seu desenho com seus créditos; a Emma só aprova.
- **Sua conta guarda mais:** as skins da comunidade que você adicionou voltam sozinhas em um celular novo, junto com seu guarda-roupa e efeitos.
- **✨ Novidades**
- As novas configurações agora viajam com a sua conta: modo Natal, pronomes e personalidade, notícias do dia, app de música e player, voz na nuvem (serviço, modelo e voz, nunca suas chaves) e a Now Bar. O que depende de cada celular (apps escolhidos, Home Assistant, chaves, desempenho) fica nele.
- A voz dela fala mais rápido: a conexão com Fish Audio e ElevenLabs abre enquanto a IA escreve, e a próxima frase é pedida enquanto a atual toca, sem pausas entre elas.
- Escolha os apps que Capri pode anunciar e ative Não perturbe quando quiser silêncio.
- Importe suas músicas baixadas para pedir faixas por título e artista; se não estiverem na biblioteca, Capri tenta o serviço escolhido.
- Capri pode escolher um modelo local conforme a memória e o espaço disponíveis.
- Conecte uma live do YouTube com sua chave para ler o chat; o Twitch é lido só colando o link, sem chave; o TikTok ainda usa a tela.
- Experimente conversa contínua no Android; a interrupção depende do cancelamento de eco do dispositivo.
- Desative as animações para manter Capri parada com diálogos e controles disponíveis.
- **Loja de skins da comunidade:** no Guarda-roupa dela, um botão novo abre skins feitas pela comunidade. Cada uma mostra quem desenhou e se foi feita com IA ou à mão, e você pode dar seu coração. Ordene por mais votadas ou mais recentes. Só aparece uma prévia leve: a skin completa é baixada quando você a adiciona, e aí fica nas roupas dela para vestir quando quiser.
- Verificação reforçada de atualizações e modelos de voz. Pareie os hooks do Termux novamente uma vez. As estatísticas são opcionais e o Ollama em outro dispositivo usa HTTPS.
- **Música, escuta e ajustes.** Adicione arquivos locais ou conecte o Spotify Connect. Busque no TIDAL e no Deezer. A Capri espera melhor as pausas e você pode buscar ajustes.
- **O Spotify conecta de verdade:** o endereço de retorno agora é `capri://spotify-callback` (o Spotify rejeitava o antigo como «não seguro») e volta sozinho para a Capri. O guia de conexão foi redesenhado e a barra de abas não o cobre mais.
- **Reprodutor renovado:** a aba Música agora é só o reprodutor (com o rosto da Capri), carrega suas playlists e curtidas do Spotify, e os controles respondem na hora. Chaves, conexão e guia ficam em Ajustes › Reprodutor.
- **Música no estilo Spotify, com a Capri:** suas playlists são cartões grandes com capa, ao abrir uma você vê as músicas e ao tocar numa abre o player grande com ela ao lado. «Troca a música para…» agora funciona por voz e chat, e o Spotify sempre toca neste aparelho, não em outro da sua conta.
- **Twitch no modo live:** cole o link do seu canal da Twitch (sem chave) e a Capri lê o chat. YouTube Live também, com sua chave.
- **Capri, sua assistente:** «apaga as luzes», «liga o ventilador da sala», «coloca o ar em 22 graus», «abre as persianas». Conecte seu Home Assistant em Ajustes › Casa inteligente (Alexa, Google Home, Hue, IKEA, Tuya e outros se conectam ao Home Assistant; não há outra via aberta). Seu token fica selado no seu celular.
- **Ligações por voz:** «liga para a mãe», «faz uma ligação para a Ana», «liga para o 555…». Ela procura o nome nos seus contatos (se você permitir em Você › Seus contatos), perdoa erros do reconhecedor e abre o telefone com o número pronto; você só toca em ligar.
- **Alarmes e temporizadores por voz:** «coloca um alarme às 7», «me acorda às 6 e meia», «temporizador de 5 minutos». Ficam no app de relógio do celular, nos 9 idiomas; escrevendo no chat também funciona.
- **Notícias do dia por conta própria:** de vez em quando, em vez de um comentário qualquer, a Capri conta em voz alta uma manchete do dia (Google Notícias no seu idioma, sem conta). Desligue em Ajustes › Notícias do dia.
- **Entende muito melhor seus comandos:** se o reconhecedor escrever «produce…» ou colocar uma palavra a mais na frente, a Capri ainda entende o verbo que você quis. Ela testa todas as versões ouvidas e fica com a que é um comando; os comandos são resolvidos no celular, sem a IA. Na primeira vez que ativar o modo Natal, ela diz «Feliz Natal, choom!».
- **Mais formas de pedir cada coisa:** pausar, próxima, volume, notícias e tocar agora também são entendidos em alemão, italiano, japonês e vietnamita, e com «quero ouvir…». A Capri dá ao reconhecedor as palavras dos seus comandos para acertar mais (só palavras fixas, nada seu).
- **O clima, dito em voz alta:** «como está o tempo?», «vai chover amanhã?» (Open-Meteo, sem conta); diga «minha cidade é…».
- **Entende você melhor:** ignora «por favor», «você pode…?», «ei» e corrige nomes que o reconhecedor escreve errado (spoti fai, wasap, you tube…). Ruídos que não são voz não ativam mais nada.
- **Twitch sem serviço externo:** a Capri se conecta ao chat do seu canal de forma anônima e somente leitura.
- **Música:** a barra do que toca pode ficar compacta e ser arrastada (a posição fica salva). Nova opção: YouTube Music, que abre a música já tocando.
- **A música agora é uma aba** do app, como Chat ou Jogos, no estilo da Capri: placas com o canto cortado, botões amarelos, o que toca num quadro ciano e a música atual em verde. Criar ou apagar uma playlist não abre mais uma caixa do sistema.
- **Como ela te trata:** em Você › Como ela te trata, escolha seus pronomes (ela, ele, elu, só o nome, ou não supor) e a personalidade dela: carinhosa, sarcástica, tímida ou animada. Ela também conhece um pouco de Cyberpunk: Edgerunners, mas só fala disso se você falar.
- **Claude (Anthropic)** agora é uma IA que você pode conectar com a sua chave.
- **Toque duplo para fazer carinho** e **Pausa** no menu rápido: ela sai por 5, 15, 30 min ou 1 h e volta sozinha.
- **Olhar minha tela** abaixo do campo de texto do chat, e a espera antes da captura vai até 10 s. O que ela diz sobre sua tela fica no chat para você responder.
- **Seus apps:** escolha o app de música e o de vídeo em vez dos padrão. «Põe um alarme às 7» cria o aviso. Se você passa dias sem falar com ela, ela fica com um pouco de ciúmes ao voltar (desliga em Você › Como ela te trata).
- Defina o intervalo para olhar a tela e a live; a IA grátis usa no mínimo 45 segundos.
- Diga «escuta esse vídeo» e a Capri ouve o que está tocando no celular (YouTube, TikTok…) e conta o que dizem. Precisa de Android 10 ou mais novo, permissão do microfone, captura de tela e uma chave do Gemini; alguns apps bloqueiam a gravação do som.
- Diga «Capri, canta» e ela canta uma musiquinha dela para te animar.
- **ElevenLabs:** em Ajustes › Voz dela na nuvem você escolhe Fish Audio ou ElevenLabs; cole sua chave e o ID de uma voz da sua conta e ela fala com ela em tempo real. A chave fica no seu celular.
- **Projetar em outra tela:** conecte uma TV ou monitor e o rosto dela ocupa a tela toda, mexe quando ela fala e mostra o que diz (Ajustes › Projetar em outra tela).
- **Ler notificações em voz alta:** nos ajustes a Capri pode dizer de quem é cada aviso, ou ler também a mensagem. Desligado até você ativar, com seus filtros de apps e Não perturbe.
- **Conversa contínua mais sólida:** usa a entrada de «chamada» do celular com cancelamento de eco e ruído, e termina sozinha após 3 minutos de silêncio.
- «Põe em vibração» e «som normal»: a Capri muda o toque do celular por voz.
- **Loja da comunidade:** agora com busca por nome ou autor.
- **Modo Natal (opcional):** neve caindo, luzinhas e frases de Natal dela. Depois de atualizar, ela pergunta se você quer; muda em Ajustes › Ela.
- **200 frases novas com a voz dela** (55 de Natal, que só tocam com o modo ligado), em espanhol e inglês. A Capri baixa sozinha ao abrir o app.
- **3 minijogos novos:** Pegue os presentes, Fusão e Corrida de dados.
- **4 roupas de Natal** no guarda-roupa dela: suéter com gorro, rena, Papai Noel e quebra-nozes.
- **Curto-circuito:** diga «Capri, curto-circuito» e a tela treme enquanto ela pula por quatro dos seus apps (nunca bancos nem carteiras) e te deixa na tela inicial.
- **Instalar e entender arquivos:** compartilhe (ou escolha com o 📎 do chat) um APK e a Capri diz que app é, se é novo ou antigo e se alguma permissão parece estranha; o instalador do Android abre para você confirmar, ela nunca instala sozinha. Com qualquer outro arquivo (um zip, um instalador…) ela diz o que parece e se é seguro.
- **Escolha seu microfone:** em Ajustes › Voz › Ouvidos você escolhe se os ouvidos dela usam o microfone automático, o do telefone ou o dos fones (com fio, USB ou Bluetooth).
- **Revisar meus apps:** diga «Capri, revisa meus apps» e ela conta quais pedem mais permissões delicadas (e quais não vêm de uma loja) para você dar uma segunda olhada. Não é antivírus e não apaga nada: você decide nos Ajustes do Android.
- **Foto no chat:** um botão 📷 na aba Chat tira uma foto na hora e manda para a Capri: ela diz o que é, traduz o que está escrito ou ajuda com o que você mostra.
- **Círculo para pesquisar (como o Google Lens):** diga «Capri, círculo para pesquisar» ou toque em ◯ sob o chat: sua tela congela, você circula algo com o dedo e a Capri diz o que é (ou traduz o que está escrito) ou manda para o Google Lens.
- **Capri sentada no chat:** ela senta na barra onde você escreve, na aba Chat.
- **Falar ao vivo com um toque:** o botão 🎙 do Chat deixa você falar com a Capri como numa ligação: ela escuta sem dizer o nome dela, responde em voz alta com frases curtas e você pode interrompê-la.
- **A voz dela por onde você quiser:** em Ajustes › Voz você escolhe se a voz sai no automático, pelo alto-falante do celular ou pelos fones.
- **Ultra leve sozinho:** em celulares muito modestos, o “Automático” escolhe o Ultra leve sozinho na primeira vez (mude em Ajustes › Desempenho).
- **Comandos em dia:** a lista do que você pode pedir traz os novos (círculo para pesquisar, escuta este vídeo, clima, notícias, alarmes, casa, curto-circuito…).
- **Tour da 1.13:** ao atualizar, ele mostra onde estão as novidades.
- **Com que frequência ela olha sua tela, do seu jeito:** agora você escolhe 10 s, 20 s, 30 s, 45 s, 1, 2, 3, 5, 10, 15 ou 30 min ou 1 h (com a IA grátis, mínimo de 45 s).

- **🎙️ GPT Live (voz em tempo real, com sua chave)**: em Ajustes > Voz > “GPT Live” coloque sua chave da OpenAI e fale com a Capri em voz alta, em tempo real, interrompendo quando quiser (ou diga “Capri, fale ao vivo”). Só começa quando você pede; a chave fica guardada cifrada no telefone. ElevenLabs e Fish Audio agora aparecem pelo nome em “Voz na nuvem”.
- **🗣️ Sua voz em todos os seus telefones (opcional):** em Ajustes > Ouvidos você pode ativar “Lembrar minha voz nos meus outros telefones”: sua impressão de voz (só números, nunca gravações) viaja com sua conta e outro telefone reconhece você na hora. Vem desligado. E “Capri, me ajuda a jogar” agora pede dicas sobre o que ela vê na sua tela (ela aconselha, não toca em nada).
- **🛠️ Erros corrigidos**
- Dá para tocar em «Aceitar» na permissão de captura de tela de novo: a Capri sai da frente enquanto ela aparece.
- O ícone de um app desinstalado não fica mais flutuando na tela.
- «Reportar uma falha» não diz mais «não é possível agora» quando o contador falha.
- O app fecha menos sozinho: se o Android recusa a inicialização, ele tenta de outro jeito e deixa o motivo no registro.
- Capri tenta usar o microfone do fone conectado e atualiza a escuta quando os dispositivos de entrada mudam.
- A voz local descarta amostras inválidas e áudio muito saturado antes da reprodução.
- O Fish verifica cada frase antes de reproduzir e descarta áudio corrompido ou muito saturado.

## 1.12.4

- **🛠️ Erros corrigidos**
- **Instala em mais celulares:** corrigido o aviso «O app não foi instalado porque o pacote parece ser inválido». O arquivo do Capri agora tem uns 55 MB em vez de 87, então baixa mais rápido e é mais difícil chegar cortado.
- **Atualizar pelo app:** se a internet cair no meio, o download continua de onde parou, e o Capri confere se o arquivo está completo antes de abrir o instalador. Não baixa mais duas vezes ao mesmo tempo.

## 1.12.3

- **✨ Novidades**
- **Botão “Colar”:** onde você coloca uma chave (sua IA, Fish Audio) ou o ID de uma voz agora há um botão “Colar” ao lado que põe o que você copiou com um toque.

## 1.12.2

- **🛠️ Erros corrigidos**
- **Idioma:** conectar sua IA ou trazer a cópia da sua conta não muda mais sozinho o idioma do app e da Capri.
- **Seus ajustes:** a cópia do seu PC ou de outro celular não muda mais o tamanho, a voz nem os modos deste, e o que você salva enquanto ela inicia não se perde mais.
- **Modo DeX:** no monitor, a Capri, os cartões e o chat dela agora aparecem num tamanho normal (antes ficavam enormes).

## 1.12.1

- **🛠️ Erros corrigidos**
- **Baixar a voz dela:** as frases e o perfil dela voltam a ser baixados (antes aparecia «No se pudo: size»).
- **Frases cortadas:** as frases gravadas dela não perdem mais o começo, e as que soavam mal foram gravadas de novo.
- **Tutorial da voz dela:** o cartão não sai mais da tela nem cobre o que mostra, e o botão Voltar fecha o tutorial.

## 1.12.0

- **✨ Novidades**
- **A voz dela na nuvem (Fish Audio):** com sua chave da Fish Audio (o modelo grátis basta) ela fala com a voz real dela em espanhol, inglês, português e japonês.
- **Veja qual voz está falando:** embaixo de cada resposta, uma cor mostra: azul é a nuvem, verde a voz dela no celular, amarelo as frases gravadas e cinza a voz do seu celular.
- **Fala mais rápido:** ela começa a falar enquanto ainda escreve a resposta.
- **«Ei Capri» sem bipes:** ela escuta o nome dela dentro do celular, sem mandar nada para a internet, e pode aprender a obedecer só você.
- **Sua conta:** entre com Google ou com seu e-mail, e seu chat, a memória dela e seus ajustes são salvos sozinhos e passam para seu outro celular.
- **Seu perfil:** sua foto ou ícone e seu nome, também ao lado das suas mensagens.
- **Mais útil:** mande PDF, Word ou áudios, pergunte qual música está tocando, peça para responder suas mensagens, as notícias do dia ou buscar no seu chat.
- **Escolha sua IA e o modelo:** salve várias chaves e escolha o modelo de cada uma. Se uma IA estiver cheia, ela passa para outra sozinha.
- **Aba Funções:** modo sono, suas aulas e o que cuida de você, num só lugar. Os ajustes estão mais organizados.
- **Crie sua própria Capri:** baixe o design dela, desenhe uma roupa e envie em Personalizar.
- **4 idiomas novos:** vietnamita, japonês, alemão e italiano.
- **E mais:** dois widgets, três minijogos, sacuda ela e ela fica tonta, rosto novo quando ela olha o celular, e a Emma no TikTok e no X.
- **🛠️ Erros corrigidos**
- **Microfone:** «Ei Capri» agora ouve de verdade sua pergunta depois do nome dela, e libera o microfone em ligações e áudios de voz.
- **A voz dela:** ela não fica mais calada no meio da resposta, as frases gravadas voltam a tocar e ela é ouvida nas suas gravações de tela.
- **Se a voz na nuvem falhar,** ela avisa o motivo e continua com outra voz.
- **Mais leve:** gasta menos bateria e esquenta menos em celulares simples ou antigos.
- **Celulares de 32 bits:** instala de novo.
- **Roupas e telas:** sem braços duplos nem roupas misturadas, e telas cheias bem ajustadas.

## 1.11.7

- O motor de voz não joga mais a resposta fora.
- Agora ela fala de verdade.
- As frases dela também no vibrar.

## 1.11.6

- Baixar a voz mais fiel não falha mais com “busy”.

## 1.11.5

- A voz dela para respostas, agora a partir do Android 10.

## 1.11.4

- O menu de pílula não cobre mais onde você escreve para ela.

## 1.11.3

- Você vê quanto falta em cada download.
- Tutorial «Como coloco a voz dela?».
- «Ouvir a voz dela» sempre responde.
- Sai o comparador A/B da voz dela.

## 1.11.2

- «Baixar a voz dela» já funciona.

## 1.11.1

- A voz fiel dela já pode ser baixada em celulares de 6 e 8 GB.
- **Lembrete:** o motor de voz dela (experimental) precisa do Android 12 ou mais novo.

## 1.11.0

- O chat é o centro do app.
- Jogos com aba própria.
- **3 jogos novos:** Lig 4, Jogo da memória (com as caras dela) e Sequência neural.
- A Capri flutuante sai da frente enquanto você joga.
- As animações de antes voltaram.
- **8 roupas novas:** Empregada, Empregada neon, Astronauta, Idol, Moletom gamer, Roqueira punk, Charra e Inverno, no Guarda-roupa dela.
- **Modo sono:** a Capri dorme com você.
- **Modo reação:** diga «Capri, vamos ver vídeos juntas» e, enquanto você vê um vídeo, ela assiste junto, dá a opinião de vez em quando e anota no chat dela para lembrar.
- **Neurodanças:** dê muito carinho (faça carinho, converse com ela) e de vez em quando ela grava uma neurodança pra você: uma lembrança dela, cena por cena, pra ver no app (Ajustes › Ajustes pessoais › Neurodanças).
- **Fala no singular:** nada de «nós» ou «a gente adora».
- Botão DOAR.
- A pílula dela na barra (Android 16+).
- Melhor em Huawei e Honor.
- Novo link do Discord.
- **Menus novos:** o menu em pílula agora tem Chat, Novidades, Comunidade, Jogos, Personalizar, Comandos e Ajustes.
- Tour guiado das novidades.
- **Capri Voice (a voz dela):** a Capri já fala com a própria voz, em espanhol latino e inglês.
- **Baixe ao atualizar:** na primeira vez que você abre o app depois de atualizar, a Capri pergunta se quer baixar a voz dela (uns 8 MB: frases e perfil).
- Todas as respostas com a voz dela (opcional, experimental).
- Modos da voz (Automático, Leve, Equilibrado, Fidelidade máx, Personalizado), comparador A/B e opções avançadas (importar, verificar, remover) em Ajustes › Ajustes de voz.

## 1.10.1

- A segunda Capri não fica mais girando.
- Microfone na Huawei (e outros).
- O Spotify toca a música.
- Instala em Huawei e Honor.
- Apoie a Capri (opcional).
- **Animações mais limpas:** em várias (dançar, guitarra, rir, se espreguiçar, ouvir, algumas dos jogos…) a Capri deslizava de lado de um quadro para outro.

## 1.10.0

- O rosto novo dela.
- Não falta mais um braço.
- O chat não se mexe mais enquanto você digita.
- **Bancos:** muitos apps de banco não funcionam com outro app por cima.
- Suas músicas no Spotify (opcional).
- Sem respostas em branco.
- Ela fala no singular.
- **Microfone:** nos celulares que escutam poucos segundos por vez, ele liga e desliga menos no silêncio.
- Ver sua tela com o Groq.
- Adeus tela branca ao dançar.
- **Jogue com ela:** xadrez, campo minado, 21, jogo da velha, pingue-pongue e pedra, papel e tesoura, sem internet.
- A memória dela não some mais.
- **Aparece do nada:** o bloco dela nas configurações rápidas ou o botão da notificação fazem ela aparecer com um glitch e um oi, mesmo vendo vídeos ou jogando.
- **Jogos cyberpunk:** a tela de jogos agora é neon de Night City, com a Capri te olhando do canto, a máscara dela como peça no jogo da velha, nas cartas e na raquete do pingue-pongue, e um carimbo no fim de cada partida.
- A Capri joga como uma rival de verdade.
- **Duas Capris:** abra dois dedos sobre ela (ou diga «Capri, se divide») e saem duas.
- Ela usa seu celular por você (opcional).
- **Histórico do chat:** em «Você», tudo o que você disse e o que ela respondeu, por dia e com busca.
- Sua pergunta não é mais cancelada.
- **Mensagens pelo WhatsApp:** «Capri, manda pra Ana no WhatsApp que já tô indo».
- **O raio dela:** quando você desinstala um app, a Capri atira nele e ele se desintegra.
- Ela se veste sozinha (opcional).
- Economia de bateria (opcional).
- Modo ícone com mais caras.
- Ela lembra melhor de você.
- **Enquanto você digita:** ela deita em cima do teclado; jogando, fica no celular dela.
- A voz dela pode ser desligada.
- **Microfone:** corrigido o «erro 12» em alguns Samsung com Android 16.
- Olhar a sua tela.
- **Groq:** não escolhe mais por engano um modelo de voz que pedia para aceitar termos.
- Notificações e barra de música.

## 1.9.1

- Menos fechamentos e telas brancas.
- **OpenRouter:** olhar fotos e vídeos não falha mais com «algo deu errado».
- Modo gamer com jogos na nuvem.
- Ela espia suas notificações.
- **Microfone:** chega de «O reconhecimento de voz falhou (erro 5)» repetido, ela lembra como o seu celular escuta, e não toca mais um bipe toda vez que o microfone liga e desliga (o som de mídia fica mudo só por um instante; nunca suas ligações, alarmes nem notificações).
- **Com mouse:** se você usa o celular com mouse, agora dá pra clicar na Capri.

## 1.9.0

- **Reportar um erro:** em Ajustes, conta o que aconteceu e chega direto pra Emma no Discord, com a versão e o registro interno de erros da Capri (sem seu nome, suas mensagens nem suas chaves).
- O menu dela na horizontal.
- **Guarda-roupa:** a aura Sandevistan não parece mais cortada (agora são três rastros limpos), as opções de Transparência mostram como ela vai ficar, e em alguns celulares a prévia dela não aparece mais como um quadrado branco.
- Suas aulas e sua agenda.
- O ícone dela nas notificações.
- Compartilhe coisas com ela.
- Ela traduz sua tela.
- Dicas pros seus jogos.
- **Modo streaming:** quando você está ao vivo (TikTok, Twitch, YouTube, Kick…), ela lê na sua tela os comentários dos seus seguidores e responde em voz alta, como sua co-host.
- **O sotaque dela:** em Ajustes › Fala com ela, escolha como ela soa no seu idioma: Brasil ou Portugal; México, Espanha, Argentina…; americano ou britânico; França ou Quebec.
- Ela reage sozinha ao que você faz.
- Dá pra ver que ela está ouvindo.
- **Discord à mão:** o botão do Discord agora fica logo abaixo do que inicia ela.
- Não trava mais ao iniciar.
- **Menos "servidores lotados":** com a IA grátis ela espera a vez em vez de desistir, e se a sua estiver cheia, outra que você deu a chave responde, pra ela sempre te responder.
- **Seu aniversário:** de vez em quando ela pergunta quando é (ou conte pra ela: "meu aniversário é 3 de maio"), e nesse dia ela te comemora: confete, te dá parabéns em voz alta e faz a festa dela.
- **Efeito Ciberpsicose:** no Guarda-roupa › Efeitos, cópias vermelhas dela tremendo em volta, como o cromo tomando conta.
- A voz dela não ativa mais sozinha quando você mexe o celular.
- Se a página dela congelar.
- **Responde mais rápido:** ela mantém aberta a conexão com a IA entre uma mensagem e outra e a prepara quando você abre o chat, então sua mensagem sai sem esperar conectar; e se um servidor travar, ela tenta outro modelo antes.
- Trocar de aba não trava mais.
- Modo leve para celulares mais antigos.
- **Menos quadros cinza:** a janela dela gasta muito menos memória gráfica, que era o que deixava partes dela em cinza e fazia ela fechar e abrir sozinha.
- O microfone não liga e desliga sem parar.
- Filtro "Muito estrito" mais fino.
- Ajustes organizados em três abas.
- Seu aniversário no app.
- **Animações novas:** ela escuta com a mão na orelha, acena no modo streaming, apaga as velas do bolo e faz a festa no seu aniversário.
- **Estatísticas anônimas:** uma vez por dia o app avisa "alguém usa a Capri" com um número aleatório (não o do seu celular), a versão, o idioma e a versão do Android, pra saber quanta gente usa.
- Modo fantasma só pra ela.
- Ela espia nas suas notificações (opcional).
- **Widget da Capri:** coloque na tela inicial, com as cores e o rosto dela (muda quando está desligada ou guardada): iniciar, conversar, olhar sua tela, vestir e guardar ou trazer, num toque.
- Ela te ouve quando você pausa um vídeo.

## 1.8.2

- As animações dela também com roupa.
- **Mais leve:** ela não carrega mais todas as animações e todas as roupas ao ligar, só cada uma quando é usada.

## 1.8.1

- O guarda-roupa, agora também como tela do app.
- **Corrigido:** em *Ajustes → Fale com ela*, os botões do filtro de ruído, de como você fala e da voz dela não faziam nada enquanto a Capri estava na sua tela.

## 1.8.0

- **O guarda-roupa dela:** novo botão *Vestir* no menu rápido (também em *Ajustes → Guarda-roupa* ou dizendo “Capri, se veste”).
- **Cyberpunk: Edgerunners:** a Capri é da segunda temporada, então o guarda-roupa tem uma seção da série, com conjuntos inspirados nas duas temporadas (David, Lucy, Rebecca, Maine, Dorio, Kiwi, Pilar, Falco, Faraday, Adam Smasher, Gloria, Sasha, D., Talia Yang, Kingsley, Roman Carax, Avida e Kyoko), acessórios da série (a cruz do David, a máscara da Kiwi, o monofio da Lucy, a mochila do Roman) e o efeito **Sandevistan**: rastros verdes, ciano e violeta atrás dela.
- Modo gamer mais confortável.
- **Mais viva:** caras novas (brava, triste, apaixonada, pensativa, concentrada, entediada, sem graça, piscadinha) conforme o que ela diz, flashes novos quando algo mexe com ela, e poses novas: quando fica entediada ela se joga de costas, senta abraçando os joelhos ou se encosta na borda da tela; dorme enroladinha e acena quando você chama.
- Animada quadro a quadro, como anime.
- Ela cuida de você e do seu celular.
- Ela não fala mais de si mesma quando olha sua tela.
- Qual IA consegue ver sua tela.
- “A IA está saturada”, bem menos.
- Comandos de voz que fazem algo de verdade.
- A voz e os ouvidos dela, do seu jeito.
- Pegar ela não falha mais.
- “Ver as boas-vindas de novo” não quebra mais nada.
- **Corrigido:** o erro “messages… content must be a string” ao olhar sua tela com um modelo do Groq que não vê imagens.
- E um segredo.

## 1.7.1

- **Menu rápido:** segurando ela, agora abre um menu curto com o que você mais usa: conversar, olhar sua tela, teleporte, satélite, guardar, alguns movimentos (pular, girar, espreguiçar…) e os modos dela como interruptores (ao vivo, fantasma, ícone, sem gravidade, gamer).
- **Ajustes mais claros:** o menu completo está organizado por seções (a IA dela, ela, seu celular, mais) e o fundo escurece (e desfoca no Android 12 ou mais novo), para dar para ler em cima de qualquer app.
- Modelo de IA em dois passos.
- O painel dela não aparece mais sem fundo em celulares mais antigos.
- Com chave do Gemini ela responde bem mais rápido.

## 1.7.0

- **Modo ícone:** na tela fica só a máscara verde dela, de olhos abertos, e dali ela continua comentando (o que vê na sua tela, torcida no modo gamer, o chat dela, uma frase de vez em quando).
- **Sem gravidade:** ela fica exatamente onde você colocar, mesmo no ar.
- Ela lembra de você.
- **IA da NVIDIA:** agora você pode colocar uma chave grátis da NVIDIA (build.nvidia.com), com muitos modelos para escolher.
- **Mais idiomas:** em *Ajustes → Idioma · Language* escolha Automático, Español, English, Français, Português ou Русский, para o app e para o que ela diz.
- Nova aba Comunidade.
- Ela comenta o que você vê.
- Agora ela vê sua tela com mais IAs.
- Ela não some mais quando chega uma notificação.
- O teclado não fecha mais sozinho.
- Ela conecta em celulares mais antigos.
- Erros que dá para entender.
- **Chat de voz:** se a IA demora para responder, ela diz em voz alta que está pensando, em vez de ficar calada.

## 1.6.2

- **Entre na comunidade:** o Discord da comunidade e o TikTok da Emma, no fim de *Ajustes* e no fim do menu da Capri.

## 1.6.1

- O modo gamer automático agora percebe de verdade quando você sai do jogo.
- Em *Ajustes → Registro* fica anotado qual app ela vê na frente e quando o modo gamer liga ou desliga, caso algum jogo não seja detectado direito.

## 1.6.0

- **Modo gamer (ideia da própria Capri):** para quando você joga.
- Modo gamer automático (opcional).

## 1.5.1

- Seus vídeos e sua música não pausam mais.
- Botão “Colar” para a sua chave de IA.
- A chave posta pelo app não fica mais pedindo outra.
- Barra de música do seu jeito.
- Avisos mais em cima.
- A Capri não se perde mais.
- A notificação dela, mais limpa.

## 1.5.0

- A Capri não sai mais disparada.
- Escolha o tamanho dela.
- **Modo fantasma:** a Capri continua na sua tela, mas não pode ser tocada e não atrapalha: seus toques passam para o app de baixo, como um shimeji fantasma.
- **Mais movimento:** ela não fica mais parada.
- A Capri vê sua tela.
- O chat não trava mais.
- Ela escolhe um modelo melhor sozinha.
- Sua chave de IA não é mais apagada.
- Ela fala mais como a Capri.

## 1.4.1

- Não tem mais zonas mortas do lado da Capri.
- Atualizar pelo app em mais celulares.

## 1.4.0

- **Cartões com animação:** os avisos das suas notificações entram deslizando com um glitch e saem do mesmo jeito, não aparecem e somem de repente.
- A barra de música não fica mais sempre.
- **Nova aba “Comandos”:** tudo o que você pode pedir para a Capri, em voz alta ou escrito no chat dela, com exemplos.
- Atualize pelo app de novo.
- Aviso do sistema quando tem versão nova.
- **Novidades fechadas:** cada versão aparece fechada, com quantas mudanças traz; toque para ler.
- “Fale com ela” mais fluido.
