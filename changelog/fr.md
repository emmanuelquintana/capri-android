# Journal des modifications (français)

Le même que CHANGELOG.md (en espagnol, l’original), en français : l’appli l’affiche quand elle est en français.

## 1.13.0

- **Chromebook :** Capri s’adapte aux fenêtres et au clavier des Chromebook.
- **Kick et TikTok en mode direct, sans clé :** colle le lien de ta chaîne Kick ou ton @pseudo TikTok et Capri lit le chat de ton direct, comme avec Twitch. Si TikTok ne répond pas, elle retourne lire les commentaires sur ton écran.
- **Menus réorganisés et recherche :** en haut de l’appli, une barre de recherche trouve n’importe quoi (réglages, fonctions, commandes, tenues…) et t’y emmène directement, carte ouverte. Les cartes de Fonctions et des longs écrans de Réglages sont maintenant repliées, avec leur nom et une ligne, pour tout voir d’un coup d’œil. Les commandes ont quitté le menu du bas (un bouton bien visible est dans Nouveautés), le lecteur se place juste avant Réglages et Réglages reste toujours en dernier. La boutique communautaire passe en premier dans Personnaliser et aussi dans Nouveautés, et le tour des nouveautés montre maintenant le scanner de sécurité et la boutique.
- **Scanner de sécurité (Fonctions) :** vérifie tes applis et tout fichier que tu choisis sans demander de permission dangereuse (les banques continuent de faire confiance à Capri). Il lit les signes d'alerte de chaque appli (ne vient pas d'une boutique, service d'accessibilité, administrateur de l'appareil, lit les SMS…) et, si tu colles ta propre clé VirusTotal gratuite, demande si des scanners connus signalent l'appli ou le fichier : seule son empreinte (SHA-256) est envoyée, jamais le fichier. Il ne supprime ni ne bloque rien ; tu décides dans les Paramètres d'Android. Ce n'est pas un antivirus complet.
- Correction : choisir un fichier pour le chat et envoyer une skin utilisaient le même code interne et pouvaient se confondre.
- **Comprend bien mieux ce que tu dis :** ce qu'entendent ses oreilles passives (petit modèle hors ligne) est retranscrit par la reconnaissance vocale du téléphone, bien plus précise, avec la langue fixée et tes commandes comme indice ; le micro amplifie seul les voix faibles. Si ton téléphone ne le permet pas, tout marche comme avant.
- **Une ouïe plus fine, avec ta clé (optionnel) :** dans les réglages de voix, tu peux faire écrire ce que tu demandes après son nom par un modèle Whisper dans le cloud, avec ta propre clé Groq (gratuite) ou OpenAI. Seul le son de cette demande sort du téléphone, jamais l'écoute passive, et ça marche sur tout Android. En cas d'échec, tout continue comme avant.
- **Commandes mal entendues, pardonnées :** si le moteur écrit « maja el volumen » ou « alo whatsapp », Capri le ramène à la commande la plus proche (heure, date, musique, volume, lampe, météo, ouvrir des applis) quand le texte tel quel n'est pas compris, sans toucher à ce qui est pour son IA.
- **Garde-robe renouvelée :** quatre nouvelles tenues de Noël (Pull de Noël, Renne, Père Noël et Casse-noisette) et des filtres par catégorie (Quotidien, Anime, Fantaisie, Gamer, Cyberpunk, Noël). Les nouveautés portent une étiquette « Nouveau », et la carte Personnaliser compte et montre toute seule ses tenues et accessoires : tout ce qui s’ajoute à la garde-robe y apparaît.
- **Accessoires de Noël pour toutes les tenues :** bois de renne lumineux, shako de casse-noisette, couronne de neige, bonnet à pompon, guirlande lumineuse, sucre d’orge et cadeau.
- **Nouveaux effets animés :** neige, lumières de Noël, étoiles, cœurs, pétales, pluie de code et glitch. Les auras s’affichent maintenant en entier dans leur miniature (elles étaient coupées) et ont chacune un nom.
- **Tenues mal découpées :** la Chasseuse de démons (et d’autres) n’a plus la jupe coupée en rectangle ni un morceau détaché à côté d’elle ; les miniatures sont nettes.
- **Envoyer ta skin se fait sur un formulaire web :** le bouton de la boutique et de « Crée ta propre Capri » ouvre la page pour envoyer ton dessin avec tes crédits ; Emma n’a qu’à l’approuver.
- **Ton compte garde plus :** les skins de la communauté que tu as ajoutées reviennent toutes seules sur un nouveau téléphone, avec ta garde-robe et tes effets.
- **✨ Nouveautés**
- Les nouveaux réglages voyagent avec ton compte : mode Noël, pronoms et personnalité, actus du jour, appli de musique et lecteur, voix dans le cloud (service, modèle et voix, jamais tes clés) et la Now Bar. Ce qui dépend de chaque téléphone (applis choisies, Home Assistant, clés, performances) reste sur lui.
- Sa voix parle plus vite : la connexion à Fish Audio et ElevenLabs s'ouvre pendant que son IA écrit, et la phrase suivante est demandée pendant que la courante est lue, sans pause entre les deux.
- Choisis les applis que Capri peut annoncer et active Ne pas déranger pour retrouver le silence.
- Importe ta musique téléchargée pour demander des titres par nom et artiste ; si un titre manque, Capri essaie le service choisi.
- Capri peut choisir un modèle local selon la mémoire et l’espace disponibles.
- Connecte un direct YouTube avec ta clé pour lire son chat ; Twitch se lit en collant simplement son lien, sans clé ; TikTok utilise encore l’écran.
- Essaie la conversation continue sur Android ; l’interruption dépend de l’annulation d’écho de l’appareil.
- Désactive les animations pour garder Capri immobile avec ses dialogues et commandes.
- **Boutique communautaire de skins:** dans sa Garde-robe, un nouveau bouton ouvre des skins faites par la communauté. Chacune indique qui l’a créée et si elle a été faite avec l’IA ou dessinée à la main, et tu peux lui donner ton cœur. Trie-les par les plus aimées ou les plus récentes. Seul un aperçu léger s’affiche : la skin complète se télécharge quand tu l’ajoutes, puis elle reste dans ses tenues pour la lui mettre quand tu veux.
- Vérification renforcée des mises à jour et des modèles vocaux. Réassocie tes hooks Termux une fois. Les statistiques sont facultatives et Ollama sur un autre appareil utilise HTTPS.
- **Musique, écoute et réglages.** Ajoute tes fichiers ou connecte Spotify Connect. Recherche dans TIDAL et Deezer. Capri attend mieux les pauses et tu peux chercher dans les réglages.
- **Spotify se connecte pour de bon :** l'adresse de retour est maintenant `capri://spotify-callback` (Spotify refusait l'ancienne comme « non sécurisée ») et revient seule dans Capri. Le guide de connexion a été refait et la barre d'onglets ne le cache plus.
- **Lecteur repensé :** l'onglet Musique n'est plus que le lecteur (avec le visage de Capri), charge vos playlists et titres likés Spotify, et les commandes répondent instantanément. Clés, connexion et guide sont dans Réglages › Lecteur.
- **Musique façon Spotify, avec Capri :** tes listes sont de grandes cartes avec pochette, une liste ouvre ses titres et un titre ouvre le grand lecteur avec elle à côté. « Change la musique pour… » marche à la voix et au chat, et Spotify joue toujours sur cet appareil, pas sur un autre de ton compte.
- **Twitch en mode direct :** colle le lien de ta chaîne Twitch (sans clé) et Capri lit le chat. YouTube Live aussi, avec ta clé.
- **Capri, ton assistante :** « éteins les lumières », « allume le ventilateur du salon », « mets la clim à 22 degrés », « ouvre les volets ». Connecte ton Home Assistant dans Réglages › Maison connectée (Alexa, Google Home, Hue, IKEA, Tuya et d’autres se connectent à Home Assistant ; il n’y a pas d’autre voie ouverte). Ton jeton reste scellé sur ton téléphone.
- **Appels par la voix :** « appelle maman », « passe un appel à Ana », « appelle le 06… ». Elle cherche le nom dans tes contacts (si tu l’autorises dans Toi › Tes contacts), pardonne les erreurs du reconnaisseur et ouvre le téléphone avec le numéro prêt ; tu n’as qu’à appeler.
- **Alarmes et minuteurs à la voix :** « mets un réveil à 7h », « réveille-moi à 6h30 », « minuteur 5 minutes ». Ils sont réglés dans l’appli Horloge de ton téléphone, en 9 langues ; en l’écrivant dans le chat aussi.
- **Actualités du jour d’elle-même :** de temps en temps, au lieu d’une remarque au hasard, Capri te dit à voix haute un gros titre du jour (Google Actualités dans ta langue, sans compte). À désactiver dans Réglages › Actualités du jour.
- **Comprend bien mieux tes ordres :** si le reconnaisseur écrit « produit… » ou ajoute un mot parasite, Capri retrouve le verbe voulu. Elle essaie toutes les versions entendues et garde celle qui est une commande ; les commandes sont traitées sur le téléphone, sans l’IA. La première fois que tu actives le mode Noël, elle dit « Joyeux Noël, choom ! ».
- **Plus de façons de tout demander :** pause, suivante, volume, actualités et lecture se comprennent aussi en allemand, italien, japonais et vietnamien, et avec « je veux écouter… ». Elle donne au reconnaisseur les mots de ses commandes pour mieux les entendre (des mots fixes seulement, rien de toi).
- **La météo, dite à voix haute :** « quel temps fait-il ? », « va-t-il pleuvoir demain ? » (Open-Meteo, sans compte) ; dis-lui « ma ville est… ».
- **Te comprend mieux :** elle ignore « s’il te plaît », « peux-tu… ? », « hé » et corrige les noms mal écrits par le reconnaisseur (spoti fai, wasap, you tube…). Les bruits qui ne sont pas une voix ne déclenchent plus rien.
- **Twitch sans service externe :** Capri se connecte au chat de ta chaîne de façon anonyme et en lecture seule.
- **Musique :** la barre de lecture peut être compacte et déplacée (position gardée). Nouvelle option : YouTube Music, qui ouvre le morceau déjà en lecture.
- **La musique est maintenant un onglet** de l'app, comme Chat ou Jeux, au style de Capri : plaques au coin coupé, boutons jaunes, le morceau en cours dans un cadre cyan et en vert dans la liste. Créer ou supprimer une liste n'ouvre plus de boîte système.
- **Comment elle te traite :** dans Toi › Comment elle te traite, choisis tes pronoms (elle, il, iel, prénom seulement, ou ne pas supposer) et sa personnalité : tendre, sarcastique, timide ou énergique. Elle connaît aussi un peu Cyberpunk : Edgerunners, mais n'en parle que si tu le fais.
- **Claude (Anthropic)** est maintenant une IA que tu peux connecter avec ta clé.
- **Double toucher pour la caresser** et **Pause** dans son menu rapide : elle part 5, 15, 30 min ou 1 h et revient toute seule.
- **Regarde mon écran** sous le champ de texte du chat, et l'attente avant la capture va jusqu'à 10 s. Ce qu'elle dit de ton écran reste dans le chat pour que tu puisses lui répondre.
- **Tes applis :** choisis l'appli de musique et celle de vidéo au lieu de celles par défaut. « Mets une alarme à 7 h » crée le rappel. Si tu passes des jours sans lui parler, elle est un peu jalouse à ton retour (désactivable dans Toi › Comment elle te traite).
- Choisis la fréquence de lecture de l’écran et du stream ; l’IA gratuite respecte un minimum de 45 secondes.
- Dis « écoute cette vidéo » et Capri entend ce qui joue sur ton téléphone (YouTube, TikTok…) et te dit ce qu’on y dit. Il faut Android 10 ou plus, l’autorisation du micro, la capture d’écran et une clé Gemini ; certaines applis bloquent l’enregistrement de leur son.
- Dis « Capri, chante » et elle te chante une petite chanson à elle pour te remonter le moral.
- **ElevenLabs :** dans Réglages › Sa voix dans le cloud tu choisis Fish Audio ou ElevenLabs ; colle ta clé et l’ID d’une voix de ton compte et elle parle avec en temps réel. La clé reste sur ton téléphone.
- **Projeter sur un autre écran :** branche une télé ou un écran et son visage remplit tout l’écran, bouge quand elle parle et affiche ce qu’elle dit (Réglages › Projeter sur un autre écran).
- **Lire les notifications à voix haute :** dans les réglages, Capri peut dire de qui vient chaque notification, ou lire aussi le message. Désactivé tant que tu ne l’actives pas, avec tes filtres d’applis et Ne pas déranger.
- **Conversation continue plus solide :** elle utilise l’entrée « appel » du téléphone avec annulation d’écho et de bruit, et s’arrête seule après 3 minutes de silence.
- « Mets en vibreur » et « son normal » : Capri change la sonnerie du téléphone à la voix.
- **Boutique communautaire :** avec une recherche par nom ou auteur.
- **Mode Noël (optionnel) :** neige qui tombe, guirlande lumineuse et ses phrases de Noël. Après la mise à jour, elle te demande si tu le veux ; à changer dans Réglages › Elle.
- **200 nouvelles phrases avec sa voix** (55 de Noël, jouées seulement avec le mode activé), en espagnol et en anglais. Capri les télécharge toute seule à l'ouverture de l'app.
- **3 nouveaux mini-jeux :** Attrape les cadeaux, Fusion et Course de dés.
- **4 tenues de Noël** dans sa garde-robe : pull avec bonnet, renne, Père Noël et casse-noisette.
- **Court-circuit :** dis « Capri, court-circuit » et l’écran tremble pendant qu’elle saute dans quatre de tes apps (jamais banques ni portefeuilles) avant de te laisser sur l’accueil.
- **Installer et comprendre les fichiers :** partage (ou choisis avec le 📎 du chat) un APK et Capri te dit quelle app c’est, si elle est récente ou ancienne et si une autorisation paraît étrange ; l’installeur d’Android s’ouvre pour que tu confirmes, elle n’installe jamais seule. Pour tout autre fichier (un zip, un installeur…), elle te dit ce que c’est et s’il est sûr.
- **Choisis ton micro :** dans Réglages › Voix › Oreilles, tu choisis si ses oreilles utilisent le micro automatique, celui du téléphone ou celui du casque (filaire, USB ou Bluetooth).
- **Vérifie mes apps :** dis « Capri, vérifie mes apps » et elle te dit lesquelles demandent le plus d’autorisations sensibles (et lesquelles ne viennent pas d’un store) pour que tu y jettes un second coup d’œil. Ce n’est pas un antivirus et elle ne supprime rien : tu décides dans les Réglages d’Android.
- **Photo dans le chat :** un bouton 📷 dans l’onglet Chat prend une photo tout de suite et l’envoie à Capri : elle te dit ce que c’est, traduit ce qui est écrit ou t’aide avec ce que tu montres.
- **Cercle pour chercher (comme Google Lens) :** dis « Capri, cercle pour chercher » ou touche ◯ sous le chat : ton écran se fige, tu entoures quelque chose du doigt et Capri te dit ce que c’est (ou traduit ce qui est écrit) ou l’envoie à Google Lens.
- **Capri assise dans le chat :** elle s’assoit sur la barre où tu écris, dans l’onglet Chat.
- **Parler en direct d’une touche :** le bouton 🎙 du Chat te laisse parler avec Capri comme lors d’un appel : elle t’écoute sans son nom, répond à voix haute en phrases courtes, et tu peux l’interrompre.
- **Sa voix où tu veux :** dans Réglages › Voix, tu choisis si sa voix sort en automatique, par le haut-parleur du téléphone ou par tes écouteurs.
- **Ultra léger tout seul :** sur les téléphones très modestes, « Automatique » choisit Ultra léger lui-même la première fois (à changer dans Réglages › Performance).
- **Commandes à jour :** la liste de ce que tu peux lui demander contient les nouvelles (cercle pour chercher, écoute cette vidéo, météo, infos, alarmes, maison, court-circuit…).
- **Visite de la 1.13 :** après la mise à jour, elle te montre où se trouve le nouveau.
- **À quelle fréquence elle regarde ton écran, à ta façon :** tu peux choisir 10 s, 20 s, 30 s, 45 s, 1, 2, 3, 5, 10, 15 ou 30 min ou 1 h (avec l’IA gratuite, 45 s minimum).

- **🎙️ GPT Live (voix en temps réel, avec ta clé)** : dans Réglages > Voix > « GPT Live », ajoute ta clé OpenAI et parle à Capri à voix haute en temps réel, en la coupant quand tu veux (ou dis « Capri, parle en direct »). Ça ne démarre que sur ta demande ; la clé est stockée chiffrée sur ton téléphone. ElevenLabs et Fish Audio apparaissent désormais par leur nom dans « Voix dans le cloud ».
- **🗣️ Ta voix sur tous tes téléphones (optionnel) :** dans Réglages > Oreilles, active « Retenir ma voix sur mes autres téléphones » : ton empreinte vocale (que des nombres, jamais d'enregistrements) voyage avec ton compte et un autre téléphone te reconnaît aussitôt. Désactivé par défaut. Et « Capri, aide-moi à jouer » lui demande maintenant des conseils sur ce qu'elle voit à l'écran (elle conseille, elle ne touche à rien).
- **🛠️ Bugs corrigés**
- On peut de nouveau toucher « Accepter » sur l'autorisation de capture d'écran : Capri s'écarte pendant qu'elle s'affiche.
- L'icône d'une appli désinstallée ne reste plus flottante à l'écran.
- « Signaler un bug » ne dit plus « pas possible maintenant » quand le compteur échoue.
- L'appli se ferme moins toute seule : si Android refuse son démarrage, elle essaie autrement et laisse la raison dans le journal.
- Capri essaie d’utiliser le micro du casque et actualise l’écoute quand les périphériques d’entrée changent.
- La voix locale rejette les échantillons invalides et les sons fortement saturés avant lecture.
- Fish vérifie chaque phrase avant lecture et rejette les sons corrompus ou très saturés.

## 1.12.4

- **🛠️ Bugs corrigés**
- **S’installe sur plus de téléphones:** corrigé le message « Application non installée, le package semble non valide ». Le fichier de Capri pèse maintenant environ 55 Mo au lieu de 87 : il se télécharge plus vite et risque moins d’arriver coupé.
- **Mettre à jour depuis l’appli:** si internet coupe en chemin, le téléchargement reprend là où il s’était arrêté, et Capri vérifie que le fichier est complet avant d’ouvrir l’installateur. Il ne se télécharge plus deux fois en même temps.

## 1.12.3

- **✨ Nouveautés**
- **Bouton « Coller » :** partout où tu entres une clé (ton IA, Fish Audio) ou l’ID d’une voix, un bouton « Coller » juste à côté met ce que tu as copié en un toucher.

## 1.12.2

- **🛠️ Bugs corrigés**
- **Langue :** connecter ton IA ou récupérer la copie de ton compte ne fait plus changer de langue l’appli et Capri toutes seules.
- **Tes réglages :** la copie de ton PC ou d’un autre téléphone ne change plus la taille, la voix ni les modes de celui-ci, et ce que tu enregistres pendant qu’elle démarre n’est plus perdu.
- **Mode DeX :** sur l’écran, Capri, ses cartes et son chat s’affichent enfin à une taille normale (avant, ils étaient énormes).

## 1.12.1

- **🛠️ Bugs corrigés**
- **Télécharger sa voix :** ses phrases et son profil se téléchargent à nouveau (avant, ça affichait « No se pudo: size »).
- **Phrases coupées :** ses phrases enregistrées ne perdent plus leur début, et celles qui sonnaient mal ont été réenregistrées.
- **Tutoriel de sa voix :** la carte ne sort plus de l’écran et ne cache plus ce qu’elle montre, et le bouton Retour le ferme.

## 1.12.0

- **✨ Nouveautés**
- **Sa voix cloud (Fish Audio) :** avec ta clé Fish Audio (le modèle gratuit suffit), elle parle avec sa vraie voix en espagnol, anglais, portugais et japonais.
- **Tu vois quelle voix parle :** sous chaque réponse, une couleur te le dit : bleu pour le cloud, vert pour sa voix sur le téléphone, jaune pour ses phrases enregistrées et gris pour la voix de ton téléphone.
- **Elle parle plus vite :** elle commence à parler pendant qu'elle écrit encore la réponse.
- **« Dis Capri » sans bips :** elle écoute son nom dans le téléphone, sans rien envoyer sur internet, et peut apprendre à n'écouter que toi.
- **Ton compte :** connecte-toi avec Google ou ton e-mail, et ton chat, sa mémoire et tes réglages s'enregistrent seuls et passent sur ton autre téléphone.
- **Ton profil :** ta photo ou ton icône et ton nom, aussi à côté de tes messages.
- **Plus utile :** envoie-lui des PDF, des Word ou des audios, demande-lui quelle chanson passe, qu'elle réponde à tes messages, les infos du jour ou qu'elle cherche dans ton chat.
- **Choisis ton IA et son modèle :** garde plusieurs clés et choisis le modèle de chacune. Si une IA est pleine, elle passe seule à une autre.
- **Onglet Fonctions :** mode sommeil, tes cours et ce qui prend soin de toi, au même endroit. Les réglages sont mieux rangés.
- **Crée ta propre Capri :** télécharge son design, dessine-lui une tenue et envoie-la depuis Personnaliser.
- **4 nouvelles langues :** vietnamien, japonais, allemand et italien.
- **Et plus :** deux widgets, trois mini-jeux, secoue-la et elle a le tournis, un nouveau visage quand elle regarde son téléphone, et Emma sur TikTok et X.
- **🛠️ Bugs corrigés**
- **Micro :** « Dis Capri » entend vraiment ta question après son nom, et libère le micro pendant les appels et les notes vocales.
- **Sa voix :** elle ne se tait plus au milieu d'une réponse, ses phrases enregistrées sonnent de nouveau et on l'entend dans tes enregistrements d'écran.
- **Si sa voix cloud échoue,** elle te dit pourquoi et continue avec une autre voix.
- **Plus légère :** moins de batterie et moins de chaleur sur les téléphones simples ou anciens.
- **Téléphones 32 bits :** elle s'installe de nouveau.
- **Tenues et écrans :** plus de bras en double ni de vêtements mélangés, et les plein écrans sont bien placés.

## 1.11.7

- Son moteur de voix ne jette plus la réponse.
- Maintenant elle parle vraiment.
- Ses phrases aussi en vibreur.

## 1.11.6

- Télécharger la voix la plus fidèle n’échoue plus avec « busy ».

## 1.11.5

- Sa voix pour les réponses, maintenant dès Android 10.

## 1.11.4

- Le menu pilule ne cache plus là où tu lui écris.

## 1.11.3

- Tu vois où en est chaque téléchargement.
- Tutoriel « Comment lui donner sa voix ? ».
- « Écouter sa voix » répond toujours.
- Le comparateur A/B de sa voix disparaît.

## 1.11.2

- « Télécharger sa voix » marche enfin.

## 1.11.1

- Sa voix fidèle se télécharge enfin sur les téléphones de 6 et 8 Go.
- **Rappel :** son moteur de voix (expérimental) demande Android 12 ou plus récent.

## 1.11.0

- Le chat est le cœur de l’appli.
- Les jeux ont leur onglet.
- 3 nouveaux jeux.
- Capri flottante s’écarte pendant que tu joues.
- Ses anciennes animations reviennent.
- 8 nouvelles tenues.
- **Mode sommeil :** Capri dort avec toi.
- **Mode réaction :** dis-lui « Capri, regardons des vidéos ensemble » et, pendant que tu regardes une vidéo, elle la regarde avec toi, donne son avis de temps en temps et le note dans son chat pour s’en souvenir.
- **Neurodanses :** donne-lui beaucoup d’affection (caresse-la, parle-lui) et de temps en temps elle t’enregistre une neurodanse : un de ses souvenirs, scène par scène, à regarder dans l’appli (Réglages › Réglages personnels › Neurodanses).
- Elle parle au singulier.
- Bouton FAIRE UN DON.
- Sa pilule dans la barre (Android 16+).
- Mieux sur Huawei et Honor.
- Nouveau lien Discord.
- **Nouveaux menus :** le menu en pilule a maintenant Chat, Nouveautés, Communauté, Jeux, Personnaliser, Commandes et Réglages.
- Visite guidée des nouveautés.
- **Capri Voice (sa voix) :** Capri parle maintenant avec sa propre voix, en espagnol latino et en anglais.
- Télécharge-la à la mise à jour.
- Toutes ses réponses avec sa voix (optionnel, expérimental).
- Modes de sa voix (Auto, Léger, Équilibré, Fidélité max, Personnalisé), comparateur A/B et options avancées (importer, vérifier, supprimer) dans Réglages › Réglages de la voix.

## 1.10.1

- La deuxième Capri ne tourne plus sur elle-même.
- Micro sur Huawei (et autres).
- Spotify joue la chanson.
- S’installe sur Huawei et Honor.
- **Soutenir Capri (facultatif) :** de temps en temps, jamais les premiers jours, un message propose de la soutenir sur PayPal.
- Animations plus propres.

## 1.10.0

- Son nouveau visage.
- Il ne lui manque plus un bras.
- Le chat ne bouge plus pendant que tu écris.
- **Banques :** beaucoup d’applis bancaires ne marchent pas avec une autre appli par-dessus.
- Tes chansons sur Spotify (optionnel).
- Plus de réponses vides.
- Elle parle au singulier.
- **Micro :** sur les téléphones qui écoutent quelques secondes à la fois, il s’allume et s’éteint moins dans le silence.
- Regarder ton écran avec Groq.
- Fini l’écran blanc quand elle danse.
- Joue avec elle.
- Sa mémoire ne s’efface plus.
- Elle surgit de nulle part.
- **Jeux cyberpunk :** l’écran des jeux est maintenant en néon de Night City, avec Capri qui te regarde depuis le coin, son masque comme pion au morpion, sur ses cartes et sur sa raquette de ping-pong, et un tampon à la fin de chaque partie.
- Capri joue comme une vraie rivale.
- **Deux Capri :** écarte deux doigts sur elle (ou dis-lui « Capri, divise-toi ») et elles sont deux.
- Elle utilise ton téléphone pour toi (optionnel).
- Historique du chat.
- Ta question n’est plus annulée.
- Messages par WhatsApp.
- **Son rayon :** quand tu désinstalles une appli, Capri lui tire dessus et la désintègre.
- Elle s’habille seule (optionnel).
- Économie de batterie (optionnel).
- Mode icône avec plus d’expressions.
- Elle se souvient mieux de toi.
- Pendant que tu écris.
- Sa voix peut être coupée.
- **Micro :** corrigé « erreur 12 » sur certains Samsung sous Android 16.
- Regarder ton écran.
- **Groq :** ne choisit plus par erreur un modèle vocal qui demandait d’accepter des conditions.
- Notifications et barre de musique.

## 1.9.1

- Moins de fermetures et d’écrans blancs.
- **OpenRouter :** regarder des photos et des vidéos n’échoue plus avec « quelque chose a échoué ».
- Mode gamer avec le cloud gaming.
- Elle jette un œil à tes notifications.
- **Micro :** plus de « La reconnaissance vocale a échoué (erreur 5) » en boucle, elle se souvient de la façon dont ton téléphone écoute, et plus de bip à chaque fois que le micro s’allume et s’éteint (le son multimédia est coupé un instant seulement ; jamais tes appels, alarmes ni notifications).
- Avec une souris.

## 1.9.0

- Signaler un bug.
- Son menu à l’horizontale.
- **Garde-robe :** l’aura Sandevistan n’a plus l’air découpée (trois traînées nettes), les options de Transparence te montrent le rendu, et sur certains téléphones son aperçu n’apparaît plus comme un carré blanc.
- Tes cours et ton agenda.
- Son icône dans tes notifications.
- Partage-lui des choses.
- Elle traduit ton écran.
- Des conseils pour tes jeux.
- **Mode streaming :** quand tu es en live (TikTok, Twitch, YouTube, Kick…), elle lit sur ton écran les commentaires de tes viewers et leur répond à voix haute, comme ta co-animatrice.
- **Son accent :** dans Réglages › Parle-lui, choisis comment elle parle dans ta langue : France ou Québec ; Mexique, Espagne, Argentine… ; américain ou britannique ; Brésil ou Portugal.
- Elle réagit toute seule à ce que tu fais.
- On voit qu'elle t'écoute.
- Discord à portée de main.
- Elle ne reste plus bloquée au démarrage.
- Moins de « serveurs saturés ».
- **Ton anniversaire :** de temps en temps elle te demande quand c'est (ou dis-le-lui : « mon anniversaire c'est le 3 mai »), et ce jour-là elle te fête : confettis, elle te le souhaite à voix haute et fait sa fête.
- **Effet Cyberpsychose :** dans sa Garde-robe › Effets, des copies rouges d'elle qui tremblent autour d'elle, comme le chrome qui prend le dessus.
- Sa voix ne se déclenche plus quand tu bouges le téléphone.
- Si sa page se fige.
- Elle répond plus vite.
- Changer d’onglet ne saccade plus.
- Mode léger pour les vieux téléphones.
- Moins de cases grises.
- Le micro ne s’allume et ne s’éteint plus sans arrêt.
- Filtre « Très strict » plus fin.
- Réglages rangés en trois onglets.
- Ton anniversaire dans l’app.
- **Nouvelles animations :** elle écoute la main à l’oreille, salue en mode streaming, souffle les bougies de son gâteau et fait sa fête pour ton anniversaire.
- **Statistiques anonymes :** une fois par jour, l’app signale « quelqu’un utilise Capri » avec un nombre au hasard (pas celui de ton téléphone), la version, la langue et la version d’Android, pour savoir combien de personnes l’utilisent.
- Mode fantôme rien que pour elle.
- Elle passe la tête dans tes notifications (optionnel).
- **Widget Capri :** mets-le sur ton écran d’accueil, à ses couleurs et avec son visage (il change quand elle est éteinte ou rangée) : la lancer, lui parler, qu’elle regarde ton écran, l’habiller, la ranger ou la sortir, d’un geste.
- Elle t’entend quand tu mets une vidéo en pause.

## 1.8.2

- Ses animations aussi avec une tenue.
- **Plus légère :** elle ne charge plus toutes ses animations et toutes ses tenues au démarrage, seulement chacune quand elle sert.

## 1.8.1

- La garde-robe, aussi comme écran de l’app.
- **Corrigé :** dans *Réglages → Lui parler*, les boutons du filtre de bruit, de ta façon de parler et de sa voix ne faisaient rien quand Capri était sur ton écran.

## 1.8.0

- **Sa garde-robe :** nouveau bouton *L’habiller* dans le menu rapide (aussi dans *Réglages → Garde-robe* ou en lui disant « Capri, habille-toi »).
- **Cyberpunk: Edgerunners :** Capri vient de la deuxième saison, alors la garde-robe a sa section de la série, avec des tenues inspirées des deux saisons (David, Lucy, Rebecca, Maine, Dorio, Kiwi, Pilar, Falco, Faraday, Adam Smasher, Gloria, Sasha, D., Talia Yang, Kingsley, Roman Carax, Avida et Kyoko), des accessoires de la série (la croix de David, le masque de Kiwi, le monofil de Lucy, le sac de Roman) et l’effet **Sandevistan** : des images rémanentes vertes, cyan et violettes derrière elle.
- Un mode gamer plus confortable.
- **Plus vivante :** de nouveaux visages (fâchée, triste, amoureuse, pensive, concentrée, qui s’ennuie, gênée, clin d’œil) selon ce qu’elle dit, de nouveaux flashs quand quelque chose la touche, et de nouvelles poses : quand elle s’ennuie, elle s’étale sur le dos, s’assoit en serrant ses genoux ou s’appuie au bord de l’écran ; elle dort roulée en boule et te fait coucou quand tu l’appelles.
- Animée image par image, comme un anime.
- Elle prend soin de toi et de ton téléphone.
- Elle ne parle plus d’elle-même quand elle regarde ton écran.
- Quelle IA peut voir ton écran.
- « L’IA est saturée », beaucoup moins.
- Des commandes vocales qui font vraiment quelque chose.
- Sa voix et ses oreilles, à ton goût.
- L’attraper ne rate plus.
- « Revoir l’accueil » ne casse plus rien.
- **Corrigé :** l’erreur « messages… content must be a string » en regardant ton écran avec un modèle Groq qui ne voit pas les images.
- Et un secret.

## 1.7.1

- **Menu rapide :** en la gardant appuyée, un menu court s’ouvre avec ce que tu utilises le plus : parler, regarder ton écran, téléport, satellite, la ranger, quelques mouvements (sauter, tourner, s’étirer…) et ses modes en interrupteurs (en direct, fantôme, icône, sans gravité, gamer).
- Des réglages plus clairs.
- Modèle d’IA en deux étapes.
- Son panneau n’apparaît plus sans fond sur les téléphones plus anciens.
- Avec une clé Gemini, elle répond bien plus vite.

## 1.7.0

- **Mode icône :** il ne reste à l’écran que son masque vert, les yeux ouverts, et elle continue à commenter de là (ce qu’elle voit sur ton écran, des encouragements en mode gamer, son chat, une phrase de temps en temps).
- **Sans gravité :** elle reste exactement là où tu la poses, même en l’air.
- Elle se souvient de toi.
- IA de NVIDIA.
- Plus de langues.
- Nouvel onglet Communauté.
- Elle commente ce que tu regardes.
- Elle voit ton écran avec plus d’IA.
- Elle ne disparaît plus quand une notification arrive.
- Le clavier ne se ferme plus tout seul.
- Elle se branche sur les téléphones plus anciens.
- Des erreurs compréhensibles.
- **Chat vocal :** si l’IA met du temps à répondre, elle dit à voix haute qu’elle réfléchit, au lieu de rester muette.

## 1.6.2

- Rejoins la communauté.

## 1.6.1

- Le mode gamer automatique remarque enfin quand tu quittes le jeu.
- *Réglages → Journal* note quelle appli elle voit devant et quand le mode gamer s’active ou se désactive, au cas où un jeu ne serait pas bien détecté.

## 1.6.0

- **Mode gamer (une idée de Capri elle-même) :** pour quand tu joues.
- Mode gamer automatique (facultatif).

## 1.5.1

- Tes vidéos et ta musique ne se mettent plus en pause.
- Bouton « Coller » pour ta clé d’IA.
- Une clé mise depuis l’appli ne redemande plus d’en mettre une.
- Barre de musique à ton goût.
- Alertes plus haut.
- Capri ne se perd plus.
- Sa notification, plus propre.

## 1.5.0

- Capri ne part plus en flèche.
- Choisis sa taille.
- **Mode fantôme :** Capri reste sur ton écran mais ne se touche pas et ne gêne pas : tes touchers passent à l’appli d’en dessous, comme un shimeji fantôme.
- Plus de mouvement.
- Capri voit ton écran.
- Le chat ne gèle plus.
- Elle choisit seule un meilleur modèle.
- Ta clé d’IA ne s’efface plus.
- Elle parle plus comme Capri.

## 1.4.1

- Plus de zones mortes à côté de Capri.
- Mise à jour depuis l’appli sur plus de téléphones.

## 1.4.0

- **Cartes animées :** les cartes de tes notifications arrivent en glissant avec un glitch et repartent pareil, au lieu d’apparaître et disparaître d’un coup.
- La barre de musique n’est plus toujours là.
- Nouvel onglet « Commandes ».
- Mise à jour depuis l’appli, à nouveau.
- Avis du système quand il y a une nouvelle version.
- **Nouveautés repliées :** chaque version s’affiche fermée, avec son nombre de changements ; touche-la pour la lire.
- « Lui parler » plus fluide.
