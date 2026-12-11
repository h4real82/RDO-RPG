import os
import shutil
import sys

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')


# =========================================================================
# ⚙️ PFAD-KONFIGURATION
# =========================================================================
SOURCE_DIR = r"D:\Projects\RDO-RPG\data\raw\textures"
TARGET_BASE_DIR = r"./apps/client/public/assets/textures"

# =========================================================================
# 🔍 ERWEITERTE FILTER-REGELN (Deckt die KAMPLETTE Karte ab)
# =========================================================================
BIOME_FILTERS = {
    # 🌲 1. Die tiefen Wälder & Wildnis (Inklusive Waldhütten & Holzfäller)
    "alpine_forest": [
        "wood", "timber", "pine", "fir", "bark", "forest", "moss", "strawberry", 
        "bigvalley", "cabin", "shack", "lumber", "tree", "stump", "foliage"
    ],
    # 🐊 2. Alle Sümpfe & Nebelländer (Inklusive Stelzenhütten)
    "bayou_swamp": [
        "swamp", "mud", "bayou", "algae", "lemoyne", "cypress", "mangrove", 
        "stdenis", "peat", "alligator", "murfree", "lagras", "bluewater"
    ],
    # 🏜️ 3. Die Wüsten, Canyons & Ödländer (Inklusive Minen & Ruinen)
    "desert_wasteland": [
        "sand", "desert", "canyon", "mesa", "tumbleweed", "armadillo", "cactus", 
        "yucca", "arid", "dust", "mine", "cholla", "gaptooth", "rio_bravo"
    ],
    # 🐄 4. Das weite Grasland & die Prärie (Inklusive aller Farmen/Ranches)
    "grassland": [
        "grass", "prairie", "heartlands", "valentine", "field", "soil", "dirt_road",
        "ranch", "emerald", "farm", "stable", "pasture", "clover", "wheat"
    ],
    # 🏔️ 5. Die schneebedeckten Gipfel (Eisige Bergketten)
    "snow_mountain": [
        "snow", "ice", "frost", "glacier", "grizzlies", "granite", "cliff", 
        "rock_snow", "blizzard", "colter", "avalanche"
    ],
    # 🏰 6. Zivilisation & künstliche Strukturen (Gleise, Straßen, Brücken)
    "urban_infrastructure": [
        "brick", "cobblestone", "sidewalk", "roof_tile", "window", "door", "saloon", 
        "iron_rail", "railroad", "bridge", "station", "plank", "concrete", "asphalt"
    ]
}

def setup_target_directories():
    """Erstellt die sortierten Zielordner im Client."""
    if not os.path.exists(TARGET_BASE_DIR):
        os.makedirs(TARGET_BASE_DIR)
        
    for folder in BIOME_FILTERS.keys():
        path = os.path.join(TARGET_BASE_DIR, folder)
        if not os.path.exists(path):
            os.makedirs(path)
    print("✅ Die gesamte Biom-Infrastruktur wurde vorbereitet.")

def filter_and_copy_assets():
    """Durchsucht deinen raw/textures-Ordner und sortiert die Assets der ganzen Map."""
    setup_target_directories()
    
    counters = {key: 0 for key in BIOME_FILTERS.keys()}
    ignored_count = 0
    total_processed = 0

    print(f"🚀 Scanne komplettes Verzeichnis auf D-Laufwerk: {SOURCE_DIR}...")

    if not os.path.exists(SOURCE_DIR):
        print(f"❌ FEHLER: Der Pfad {SOURCE_DIR} wurde nicht gefunden. Bitte warte auf OpenIV.")
        return

    for root, _, files in os.walk(SOURCE_DIR):
        for filename in files:
            # Akzeptiert .ytd Container sowie extrahierte Grafiken (.png, .dds)
            if not filename.lower().endswith(('.ytd', '.png', '.dds')):
                continue
                
            total_processed += 1
            lower_name = filename.lower()
            matched = False

            for biome, keywords in BIOME_FILTERS.items():
                if any(keyword in lower_name for keyword in keywords):
                    source_path = os.path.join(root, filename)
                    target_path = os.path.join(TARGET_BASE_DIR, biome, filename)
                    
                    shutil.copy2(source_path, target_path)
                    counters[biome] += 1
                    matched = True
                    break
            
            if not matched:
                ignored_count += 1

    print("\n========================================================================")
    print("📊 MAMMUT-SORTIERUNG ABGESCHLOSSEN (KAMPLETTE WELTKARTE)")
    print("========================================================================")
    print(f"Gesamt verarbeitete Dateien: {total_processed}")
    for biome, count in counters.items():
        print(f"  📂 {biome.upper()}: {count} Assets erfolgreich einsortiert")
    print(f"  🛑 Nicht relevante Dateien (z.B. Charakter-Kleidung, Blut): {ignored_count}")
    print("========================================================================")
    print("🎉 Deine KI kann nun lückenlos die gesamte Welt mit echten Texturen füllen!")

if __name__ == "__main__":
    filter_and_copy_assets()
