const path = require("path");
const express = require("express");
const app = express();
const { MongoClient, ObjectId } = require("mongodb");
const client = new MongoClient("mongodb://localhost:27017");

async function demarrer() {
    await client.connect();
    console.log("MongoDB connecté");

    const db = client.db("noel_solidaire");
    const lettres = db.collection("lettres");
    const dons = db.collection("dons");

    app.use(express.json());

    app.use(express.static(path.join(__dirname, "public")));

    app.get("/api/test", (req, res) => {
        res.json({ message: "Serveur disponible" });
    });

    app.get("/api/lettres/nombre", async (req, res) => {
        const nbLettres = await lettres.countDocuments()
        res.json({nbLettres})
    });

    app.get("/api/tableau-de-bord", async (req, res) => {
        const resultats = await lettres.aggregate([
            { $unwind: "$souhaits"},
            { $count: "totalSouhaits"}
        ]).toArray();

        const totaux = await dons.aggregate([ 
            {
                $group: {
                    _id: null,
                    quantiteCollectee: { $sum: "$quantite"}
                }
             }
        ]).toArray();

        const quantiteCollectee = totaux[0]?.quantiteCollectee ?? 0;
        const totalSouhaits = resultats[0]?.totalSouhaits ?? 0;
        
        res.json({totalSouhaits, quantiteCollectee})
    } );

    app.get("/api/besoins/produits", async (req, res) => {
        const classement = await lettres.aggregate([
            { $unwind: "$souhaits"},
            { $group: { _id: "$souhaits.produit", total: { $sum: 1 } } },
            { $sort: { total: -1, _id: 1 } },
            { $limit: 10 },
            { $project: { _id: 0, produit: "$_id", total: 1 } }
        ]).toArray();

        res.json(classement);

    });

    app.get("/api/besoins/categories", async (req, res) => {
        const classement = await lettres.aggregate([
            { $unwind: "$souhaits" },
            { $group: { _id: "$souhaits.categorie", total: { $sum: 1 } } },
            { $sort: { total: -1, _id: 1 } },
            { $project: { _id: 0, categorie: "$_id", total: 1 } }
        ]).toArray();
        
        res.json(classement);
    })

    app.post("/api/dons", async (req, res) => {

        const { donneur, produit, categorie, quantite } = req.body ?? {};

        if (typeof donneur !== "string" || typeof produit !== "string" || typeof categorie !== "string") {
            return res.status(400).json({erreur: "Champs invalides"});
        }

        const don = {
            donneur: donneur.trim() || "Anonyme",
            produit: produit.trim(),
            categorie: categorie.trim(),
            quantite: quantite,
            dateReception: new Date()
        };

        if (don.donneur.length > 100 || !don.produit || don.produit.length > 40 || !don.categorie) {
            return res.status(400).json({erreur: "Champs invalides"});
        }

        if (!Number.isInteger(don.quantite) || don.quantite < 1 || don.quantite > 99999) {
            return res.status(400).json({erreur: "Quantité invalide"});
        }

        try {
            const resultat = await dons.insertOne(don);
            res.status(201).json({_id: resultat.insertedId,...don});

        } catch (erreur) {
            if (erreur.code === 121) {
                return res.status(400).json({erreur: "Le don ne respecte pas le schéma MongoDB"});
            }
            console.error(erreur);
            res.status(500).json({erreur: "Erreur lors de l'enregistrement"});
        }
    });

    app.get("/api/dons", async (req, res) => {

        const filtre = req.query.categorie
            ? { categorie: req.query.categorie }
            : {};

        if (typeof req.query.categorie !== "string" &&
            req.query.categorie !== undefined) {
            return res.status(400).json({erreur: "Catégorie invalide"});
        }

        const listeDons = await dons.find(filtre).toArray();

        res.json(listeDons);
    });

    app.patch("/api/dons/:id", async (req, res) => {

        const id = req.params.id;

        if (!ObjectId.isValid(id)) {
            return res.status(400).json({ erreur: "Identifiant invalide"});
        }

        const { donneur, quantite } = req.body ?? {};

        if (typeof donneur !== "string" || donneur.trim().length > 100) {
            return res.status(400).json({erreur: "Donneur invalide"});
        }

        if (!Number.isInteger(quantite) || quantite < 1 || quantite > 99999) {
            return res.status(400).json({erreur: "Quantité invalide"});
        }

        const resultat = await dons.updateOne(
            { _id: new ObjectId(id) },
            {
                $set: {
                    donneur: donneur.trim() || "Anonyme",
                    quantite: quantite
                }
            }
        );

        if (resultat.matchedCount === 0) {
            return res.status(404).json({erreur: "Don introuvable"});
        }

        res.json({ modifie: true });
    });

    app.delete("/api/dons/:id", async (req, res) => {

        const id = req.params.id;

        if (!ObjectId.isValid(id)) {
            return res.status(400).json({erreur: "Identifiant invalide"});
        }

        const resultat = await dons.deleteOne({_id: new ObjectId(id)});

        if (resultat.deletedCount === 0) {
            return res.status(404).json({erreur: "Don introuvable"});
        }

        res.json({ supprime: true });
    });

    app.listen(3000, () => {
        console.log("Serveur : http://localhost:3000");
    });
}

demarrer().catch(console.error)