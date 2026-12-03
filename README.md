# Noël solidaire 🎄

Application web de gestion d'une collecte de jouets, réalisée avec **Node.js, Express et MongoDB**. Elle permet de consulter les besoins issus des lettres au Père Noël et de suivre les dons reçus.

## Fonctionnalités

- Tableau de bord : nombre total de souhaits, quantité de jouets collectés et progression de la collecte.
- Classement des 10 produits les plus demandés et répartition des besoins par catégorie.
- Ajout de dons, consultation et filtrage par catégorie.
- Modification du donneur et de la quantité d'un don, suppression d'un don.
- Interface sur le thème de Noël avec neige et animation après un don réussi, tenant compte de la préférence de réduction des animations.

## Prérequis

- **Node.js 20.19.0 minimum**, avec npm.
- **MongoDB**, accessible à l'adresse `mongodb://localhost:27017`.
- **mongosh**, pour créer la collection et appliquer la validation.
- **MongoDB Database Tools** (`mongoimport`) et **jq**, pour importer les lettres.
- **Bash**, pour exécuter le script d'import.
- **Docker**, si vous utilisez la méthode de démarrage MongoDB proposée ci-dessous.

## 1. Installer le projet

```bash
git clone https://github.com/Yellow-pik/Noel-solidaire.git
cd Noel-solidaire
npm ci
```

`npm ci` installe les dépendances à partir du fichier `package-lock.json`. Les commandes suivantes s'exécutent depuis la racine du projet.

## 2. Démarrer MongoDB

Si MongoDB fonctionne déjà en local sur le port **27017**, passez directement à l'étape suivante. Sinon, vous pouvez démarrer une instance avec Docker :

```bash
docker run -d --name mongodb-noel \
  -p 127.0.0.1:27017:27017 \
  -v mongodb-noel-data:/data/db \
  mongo:8.0
```

Le volume `mongodb-noel-data` conserve les données lors de l'arrêt du conteneur. Pour arrêter puis redémarrer cette instance :

```bash
docker stop mongodb-noel
docker start mongodb-noel
```

Vérifier la connexion avec `mongosh` installé sur votre machine :

```bash
mongosh "mongodb://localhost:27017/noel_solidaire" --eval 'db.runCommand({ ping: 1 })'
```

Le résultat doit contenir `ok: 1`.

## 3. Créer la collection `dons` et appliquer le JSON Schema

La règle de validation est fournie dans [`dataset-mongodb-liste-noel/schema-dons.json`](dataset-mongodb-liste-noel/schema-dons.json). Le serveur ne l'applique pas automatiquement : cette étape est nécessaire pour reproduire la base utilisée par l'application.

Exécuter cette commande **depuis la racine du projet** :

```bash
mongosh "mongodb://localhost:27017/noel_solidaire" <<'EOF'
const fs = require("fs");
const schema = JSON.parse(fs.readFileSync("dataset-mongodb-liste-noel/schema-dons.json", "utf8"));

if (db.getCollectionNames().includes("dons")) {
  printjson(db.runCommand({
    collMod: "dons",
    validator: schema,
    validationLevel: "strict",
    validationAction: "error"
  }));
} else {
  printjson(db.createCollection("dons", {
    validator: schema,
    validationLevel: "strict",
    validationAction: "error"
  }));
}
EOF
```

Cette commande crée la collection si elle n'existe pas, ou met à jour sa validation si elle existe déjà, sans supprimer les dons. Le mode **`strict`** valide les nouvelles insertions et les mises à jour. Le comportement **`error`** refuse les écritures invalides, au lieu de simplement émettre un avertissement. L'application de la règle ne contrôle pas rétroactivement les documents déjà enregistrés.

### Règles des dons

Tous les champs ci-dessous sont obligatoires.

| Champ | Type BSON | Contraintes |
| --- | --- | --- |
| `donneur` | `string` | 100 caractères maximum |
| `produit` | `string` | De 1 à 40 caractères |
| `categorie` | `string` | Une des catégories autorisées dans le schéma |
| `quantite` | `int` | Entier de 1 à 99 999 |
| `dateReception` | `date` | Date BSON |

Catégories autorisées : `construction`, `créatif`, `déguisement et action`, `figurine et collection`, `imaginaire`, `jeu de société`, `livre et audio`, `peluche`, `plein air et nature`, `poupée`, `puzzle`, `sciences et éducatif`, `sport`, `véhicule`, `électronique`, `autre`.

### Vérifier la validation

Afficher la configuration de la collection :

```bash
mongosh "mongodb://localhost:27017/noel_solidaire" --eval 'db.getCollectionInfos({ name: "dons" })'
```

Le champ `options` doit contenir le validateur, `validationLevel: 'strict'` et `validationAction: 'error'`.

Essayer d'insérer un document invalide :

```bash
mongosh "mongodb://localhost:27017/noel_solidaire" --eval 'db.dons.insertOne({ donneur: "Test" })'
```

MongoDB doit refuser cette insertion avec une erreur **`Document failed validation`** (code **121**), car plusieurs champs obligatoires sont absents. Aucun don n'est ajouté par ce test.

## 4. Importer les lettres de départ

Les données de départ restent disponibles dans le **dépôt source fourni avec le sujet**. Le dossier `lettres/` est exclu de ce dépôt par `.gitignore`.

Récupérer les **407 fichiers JSON** du jeu de données et les placer dans :

```text
dataset-mongodb-liste-noel/lettres/
```

Les fichiers peuvent être répartis dans des sous-dossiers. Après avoir installé `jq` et `mongoimport`, lancer :

```bash
bash dataset-mongodb-liste-noel/import-noel.sh
```

Le script vérifie la présence des 407 fichiers et leur syntaxe JSON avant de les importer dans la collection `lettres` de la base `noel_solidaire`.

**Lancer cet import une seule fois sur une collection vide.** Il ne vide pas la collection et ne déduplique pas les documents : une nouvelle exécution peut créer des doublons ou rencontrer des identifiants déjà présents.

Vérifier le nombre de lettres :

```bash
mongosh "mongodb://localhost:27017/noel_solidaire" --eval 'db.lettres.countDocuments()'
```

Sur une base initialement vide, le résultat attendu après l'import est **407**. La collection `dons` peut rester vide au départ : les dons sont ajoutés depuis l'interface.

## 5. Lancer l'application

```bash
node server.js
```

Le terminal doit afficher :

```text
MongoDB connecté
Serveur : http://localhost:3000
```

Ouvrir **[http://localhost:3000](http://localhost:3000)** dans un navigateur. Garder le terminal ouvert ; utiliser `Ctrl+C` pour arrêter le serveur.

La connexion MongoDB, le nom de base `noel_solidaire` et le port HTTP `3000` sont définis dans `server.js`. Le projet ne contient pas de script `npm start` ni de configuration `.env` utilisée par le serveur.

## API

| Méthode | Route | Description |
| --- | --- | --- |
| `GET` | `/api/test` | Vérifie la disponibilité du serveur |
| `GET` | `/api/lettres/nombre` | Retourne le nombre de lettres |
| `GET` | `/api/tableau-de-bord` | Retourne le total de souhaits et la quantité collectée |
| `GET` | `/api/besoins/produits` | Retourne les 10 produits les plus demandés |
| `GET` | `/api/besoins/categories` | Retourne le nombre de souhaits par catégorie |
| `GET` | `/api/dons` | Liste les dons ; filtre facultatif `?categorie=peluche` |
| `POST` | `/api/dons` | Ajoute un don |
| `PATCH` | `/api/dons/:id` | Modifie le donneur et la quantité |
| `DELETE` | `/api/dons/:id` | Supprime un don |

Exemple d'ajout, une fois la validation configurée et le serveur démarré :

```bash
curl -X POST http://localhost:3000/api/dons \
  -H 'Content-Type: application/json' \
  -d '{"donneur":"Noé","produit":"Ours en peluche","categorie":"peluche","quantite":2}'
```

Le serveur ajoute `dateReception` et MongoDB génère `_id`. Une création réussie renvoie le statut **201** et le don enregistré. Un nom de donneur vide est remplacé par `Anonyme`.

## Organisation du projet

| Chemin | Rôle |
| --- | --- |
| `server.js` | Serveur Express, connexion MongoDB et routes API |
| `public/` | Interface HTML, styles, JavaScript et images |
| `package.json` / `package-lock.json` | Dépendances et versions verrouillées |
| `dataset-mongodb-liste-noel/schema-dons.json` | Règle de validation MongoDB des dons |
| `dataset-mongodb-liste-noel/import-noel.sh` | Script d'import des lettres |
| `dataset-mongodb-liste-noel/lettres/` | Données source à récupérer séparément, ignorées par Git |

## En cas de problème

- **Connexion MongoDB refusée** : vérifier que MongoDB est démarré et accessible sur `localhost:27017`.
- **Port 3000 déjà utilisé** : arrêter l'autre application qui utilise ce port avant de relancer le serveur.
- **`jq introuvable` ou `mongoimport introuvable`** : installer l'outil concerné et vérifier qu'il est disponible dans le `PATH`.
- **407 fichiers attendus** : vérifier le nombre de fichiers JSON et leur emplacement dans `dataset-mongodb-liste-noel/lettres/`.
- **Classements et catégories vides** : vérifier que les lettres ont été importées dans la bonne base.
- **Don refusé par le schéma MongoDB** : vérifier les champs obligatoires, la catégorie, le type et les limites de quantité.

Le projet ne dispose pas de tests automatisés configurés ; le script `npm test` est celui généré par défaut et échoue volontairement. Pour une vérification manuelle, tester l'accès à `/api/test`, les classements, puis l'ajout, la modification, le filtrage et la suppression d'un don.
