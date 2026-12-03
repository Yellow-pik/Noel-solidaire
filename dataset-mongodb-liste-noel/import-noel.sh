#!/bin/bash
set -e
# Retrouver le dossier du script, même si le terminal est ailleurs.
dossier="$(cd "$(dirname "$0")" && pwd)"
lettres="$dossier/lettres"
# Vérifier les outils.
command -v jq >/dev/null || { echo "jq introuvable"; exit 1; }
command -v mongoimport >/dev/null || { echo "mongoimport introuvable"; exit 1; }
# Vérifier la présence des 407 fichiers.
nombre=$(find "$lettres" -type f -name '*.json' | wc -l | tr -d '[:space:]')
if [ "$nombre" -ne 407 ]; then
echo "Import annulé : 407 fichiers attendus, $nombre trouvés."
exit 1
fi
# Valider tous les fichiers avant de commencer l'import.
echo "Validation des fichiers JSON..."
while IFS= read -r -d '' fichier; do
if ! jq -e . "$fichier" >/dev/null 2>&1; then
echo "JSON invalide : $fichier"
exit 1
fi
done < <(find "$lettres" -type f -name '*.json' -print0)
echo "407 fichiers JSON valides."
# Envoyer un document par fichier vers MongoDB.
compteur=0
while IFS= read -r -d '' fichier; do
if ! mongoimport \
--uri="mongodb://localhost:27017" \
--db="noel_solidaire" \
--collection="lettres" \
--type=json \
--file="$fichier" \
--quiet; then
echo "Import interrompu : $fichier"
exit 1
fi
compteur=$((compteur + 1))
done < <(find "$lettres" -type f -name '*.json' -print0)
echo "$compteur fichiers importés avec succès."