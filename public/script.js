async function lireDonnees(url) {
    const reponse = await fetch(url);
    if (!reponse.ok) throw new Error("Données indisponibles");
    return reponse.json();
}

function afficherMessageTableau(tableau, texte, colonnes = 2) {
    tableau.textContent = "";
    const cellule = tableau.insertRow().insertCell();
    cellule.colSpan = colonnes;
    cellule.className = "empty";
    cellule.textContent = texte;
}

async function chargerTableauDeBord() {
    const souhaits = document.getElementById("total-souhaits");
    const dons = document.getElementById("total-dons");
    const progression = document.getElementById("progression");

    try {
        const { totalSouhaits, quantiteCollectee } = await lireDonnees("/api/tableau-de-bord");
        souhaits.textContent = totalSouhaits;
        dons.textContent = quantiteCollectee;
        progression.hidden = totalSouhaits === 0;
        progression.max = Math.max(totalSouhaits, 1);
        progression.value = Math.min(quantiteCollectee, progression.max);
        return true;
    } catch {
        souhaits.textContent = "—";
        dons.textContent = "—";
        progression.hidden = true;
        return false;
    }
}

async function chargerProduits() {
    const tableau = document.getElementById("produits");
    let donnees;
    try {
        donnees = await lireDonnees("/api/besoins/produits");
    } catch {
        afficherMessageTableau(tableau, "Le classement des jouets est indisponible.");
        return;
    }
    if (donnees.length === 0) {
        afficherMessageTableau(tableau, "Aucun jouet demandé pour le moment.");
        return;
    }
    tableau.textContent = "";

    for (const produit of donnees) {
        const ligne = tableau.insertRow();

        ligne.insertCell().textContent = produit.produit;
        ligne.insertCell().textContent = produit.total;
    }
}

async function chargerCategories() {
    const tableau = document.getElementById("categories");
    const select = document.getElementById("categorie");
    const filtre = document.getElementById("filtre-categorie");
    let donnees;
    try {
        donnees = await lireDonnees("/api/besoins/categories");
    } catch {
        afficherMessageTableau(tableau, "Le classement des catégories est indisponible.");
        select.options[0].textContent = "Catégories indisponibles";
        return;
    }
    tableau.textContent = "";
    select.innerHTML = '<option value="">Sélectionner une catégorie</option>';
    filtre.innerHTML = '<option value="">Toutes les catégories</option>';
    if (donnees.length === 0) {
        afficherMessageTableau(tableau, "Aucune catégorie demandée pour le moment.");
        select.options[0].textContent = "Aucune catégorie disponible";
        return;
    }
    for (const categorie of donnees) {
        const ligne = tableau.insertRow();

        ligne.insertCell().textContent = categorie.categorie;
        ligne.insertCell().textContent = categorie.total;

        const option = document.createElement("option");

        option.value = categorie.categorie;
        option.textContent = categorie.categorie;

        select.appendChild(option);
        filtre.appendChild(option.cloneNode(true));
    }
}

function ajoutDon() {
    const formulaire = document.getElementById("form-don");
    const bouton = formulaire.querySelector('button[type="submit"]');
    const statut = document.getElementById("don-statut");
    const celebration = document.getElementById("celebration-don");
    let finCelebration;

    formulaire.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (bouton.disabled) return;

        bouton.disabled = true;
        clearTimeout(finCelebration);
        celebration.hidden = true;
        statut.textContent = "";
        delete statut.dataset.etat;

        try {
            const reponse = await fetch("/api/dons", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    donneur: document.getElementById("donneur").value,
                    produit: document.getElementById("produit").value,
                    categorie: document.getElementById("categorie").value,
                    quantite: Number(document.getElementById("quantite").value)
                })
            });
            const resultat = await reponse.json();

            if (!reponse.ok) {
                statut.dataset.etat = "erreur";
                statut.textContent = resultat.erreur || "Le don a été refusé.";
                return;
            }
            if (!resultat._id) throw new Error("Confirmation du don manquante");

            formulaire.reset();
            statut.dataset.etat = "succes";
            statut.textContent = "Merci ! Ton don a bien été enregistré.";
            if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
                celebration.hidden = false;
                finCelebration = setTimeout(() => { celebration.hidden = true; }, 3000);
            }
            const actualisations = await Promise.all([chargerTableauDeBord(), chargerDons()]);
            if (actualisations.includes(false)) {
                statut.textContent = "Ton don est enregistré. Recharge la page pour actualiser les données.";
            }
        } catch {
            statut.dataset.etat = "erreur";
            statut.textContent = "Impossible de confirmer le don. Vérifie la liste avant de réessayer.";
        } finally {
            bouton.disabled = false;
        }
    });
}

async function chargerDons() {

    const filtre = document.getElementById("filtre-categorie");
    const categorie = filtre.value;

    const url = categorie
        ? `/api/dons?categorie=${encodeURIComponent(categorie)}`
        : "/api/dons";

    const tableau = document.getElementById("liste-dons");
    let donnees;
    try {
        donnees = await lireDonnees(url);
    } catch {
        if (filtre.value === categorie) {
            afficherMessageTableau(tableau, "La liste des dons est indisponible.", 6);
        }
        return false;
    }
    if (filtre.value !== categorie) return true;

    if (donnees.length === 0) {
        afficherMessageTableau(tableau, "Aucun don enregistré", 6);
        return true;
    }

    tableau.textContent = "";
    for (const don of donnees) {

        const ligne = tableau.insertRow();

        ligne.insertCell().textContent =
            new Date(don.dateReception).toLocaleDateString("fr-FR");

        ligne.insertCell().textContent = don.donneur;
        ligne.insertCell().textContent = don.produit;
        ligne.insertCell().textContent = don.categorie;
        ligne.insertCell().textContent = don.quantite;

        const actions = ligne.insertCell();
        const boutonModifier = document.createElement("button");

        boutonModifier.textContent = "Modifier";
        boutonModifier.className = "btn-modifier";
        boutonModifier.onclick = () => modifierDon(don);

        actions.appendChild(boutonModifier);

        const boutonSupprimer = document.createElement("button");

        boutonSupprimer.textContent = "Supprimer";
        boutonSupprimer.className = "btn-supprimer";
        boutonSupprimer.onclick = () => supprimerDon(don._id);

        actions.appendChild(boutonSupprimer);
    }
    return true;
}

async function modifierDon(don) {

    const donneur = prompt("Modifier le donneur :", don.donneur);

    if (donneur === null) return;

    const quantite = prompt("Modifier la quantité :", don.quantite);

    if (quantite === null) return;

    const reponse = await fetch(`/api/dons/${don._id}`, {
        method: "PATCH",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify({
            donneur: donneur,
            quantite: Number(quantite)
        })
    });

    const resultat = await reponse.json();

    if (!reponse.ok) {
        alert(resultat.erreur);
        return;
    }

    await chargerDons();
    await chargerTableauDeBord();
}

async function supprimerDon(id) {

    const confirmation = confirm("Voulez-vous vraiment supprimer ce don ?");

    if (!confirmation) return;

    const reponse = await fetch(`/api/dons/${id}`, {
        method: "DELETE"
    });

    const resultat = await reponse.json();

    if (!reponse.ok) {
        alert(resultat.erreur);
        return;
    }

    await chargerDons();
    await chargerTableauDeBord();
}


chargerTableauDeBord();
chargerProduits();
chargerCategories();
ajoutDon();
document.getElementById("filtre-categorie").addEventListener("change", chargerDons);
chargerDons();
