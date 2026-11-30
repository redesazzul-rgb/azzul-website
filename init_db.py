import sqlite3
import os
import secrets

DB_PATH = os.environ.get('DATABASE_PATH', 'reservas.db')
MIGRATION_PATH = os.path.join('migrations', '001_bookings_ical_channel_sync.sql')


def init_db(reset=False):
    if reset and os.path.exists(DB_PATH):
        os.remove(DB_PATH)

    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()

    with open(MIGRATION_PATH, 'r', encoding='utf-8') as f:
        cursor.executescript(f.read())

    count = cursor.execute('SELECT COUNT(*) FROM properties').fetchone()[0]
    if count == 0:
        properties_data = [
            (
                "Casa 1 · Villa Aqua — San Blas",
                "villa-aqua",
                "Exclusiva villa de primer nivel construida con tecnología monolítica AZZUL ICF. Cuenta con piscina privada rodeada de jardín tropical, aislamiento termoacústico R-22+ y acabados arquitectónicos de alta gama.",
                6,
                200.0,
                40.0,
                2,
                0.13,
                "azzul-aqua-" + secrets.token_hex(8),
                1,
                "1er Nivel · Piscina Privada",
                "Piscina Privada,Wi-Fi de Alta Velocidad,Aire Acondicionado,Parqueo Privado,Cocina Equipada,Barbacoa,Smart TV,Seguridad 24/7",
                "assets/hogar/04_Sala_Comedor_Integral/AZZ-INT-001.png",
                "assets/hogar/04_Sala_Comedor_Integral/AZZ-INT-001.png,assets/hogar/01_Cocinas/AZZ-COC-001.png,assets/hogar/02_Banos/AZZ-BAN-005.png,assets/hogar/03_Closets_Dormitorios/AZZ-CLO-003.png",
                "Check-in: 3:00 PM\nCheck-out: 11:00 AM\nNo se permite fumar dentro de la villa\nSilencio después de las 10:00 PM\nCapacidad máxima: 6 huéspedes"
            ),
            (
                "Casa 2 · Villa Coral — San Blas",
                "villa-coral",
                "Lujo moderno en primer nivel con piscina privada, comedor exterior y climatización eficiente gracias al sistema estructural AZZUL ICF. Ideal para familias y escapadas privadas frente a la costa.",
                6,
                200.0,
                40.0,
                2,
                0.13,
                "azzul-coral-" + secrets.token_hex(8),
                1,
                "1er Nivel · Piscina Privada",
                "Piscina Privada,Wi-Fi de Alta Velocidad,Aire Acondicionado,Parqueo Privado,Cocina Equipada,Comedor Exterior,Barbacoa,Smart TV",
                "assets/hogar/04_Sala_Comedor_Integral/AZZ-INT-004.png",
                "assets/hogar/04_Sala_Comedor_Integral/AZZ-INT-004.png,assets/hogar/01_Cocinas/AZZ-COC-002.png,assets/hogar/02_Banos/AZZ-BAN-003.png,assets/hogar/03_Closets_Dormitorios/AZZ-CLO-001.png",
                "Check-in: 3:00 PM\nCheck-out: 11:00 AM\nNo se permite fumar dentro de la villa\nMascotas pequeñas bajo aviso previo\nCapacidad máxima: 6 huéspedes"
            ),
            (
                "Casa 3 · Terraza Brisa — San Blas",
                "terraza-brisa",
                "Residencia elevada de segundo nivel con terraza panorámica privada para contemplar el atardecer y la brisa marina de San Blas con total confort acústico y térmico.",
                4,
                150.0,
                30.0,
                1,
                0.13,
                "azzul-brisa-" + secrets.token_hex(8),
                1,
                "2do Nivel · Terraza Panorámica",
                "Terraza Panorámica,Wi-Fi de Alta Velocidad,Aire Acondicionado,Parqueo Privado,Cocina Equipada,Hamaca,Smart TV",
                "assets/hogar/04_Sala_Comedor_Integral/AZZ-INT-005.png",
                "assets/hogar/04_Sala_Comedor_Integral/AZZ-INT-005.png,assets/hogar/01_Cocinas/AZZ-COC-003.png,assets/hogar/02_Banos/AZZ-BAN-004.png,assets/hogar/03_Closets_Dormitorios/AZZ-CLO-002.png",
                "Check-in: 3:00 PM\nCheck-out: 11:00 AM\nNo se permite fumar dentro de la villa\nNo se permiten mascotas\nCapacidad máxima: 4 huéspedes"
            ),
            (
                "Casa 4 · Terraza Cielo — San Blas",
                "terraza-cielo",
                "Villa de segundo nivel con amplia terraza abierta al cielo de San Blas, techos altos, cocina completa y aislamiento termoacústico AZZUL ICF para un descanso ininterrumpido.",
                4,
                150.0,
                30.0,
                1,
                0.13,
                "azzul-cielo-" + secrets.token_hex(8),
                1,
                "2do Nivel · Terraza de Lujo",
                "Terraza de Lujo,Wi-Fi de Alta Velocidad,Aire Acondicionado,Parqueo Privado,Cocina Completa,Área de Estar Exterior,Smart TV",
                "assets/hogar/04_Sala_Comedor_Integral/AZZ-INT-006.png",
                "assets/hogar/04_Sala_Comedor_Integral/AZZ-INT-006.png,assets/hogar/01_Cocinas/AZZ-COC-005.png,assets/hogar/02_Banos/AZZ-BAN-007.png,assets/hogar/03_Closets_Dormitorios/AZZ-CLO-006.png",
                "Check-in: 3:00 PM\nCheck-out: 11:00 AM\nNo se permite fumar dentro de la villa\nNo se permiten fiestas o eventos\nCapacidad máxima: 4 huéspedes"
            )
        ]

        cursor.executemany('''
            INSERT INTO properties (
                name, slug, description, capacity, base_price_per_night, cleaning_fee,
                min_nights, tax_rate, ical_export_token, is_active, level, amenities,
                cover_image, gallery_images, rules
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ''', properties_data)

    conn.commit()
    conn.close()
    print(f"Base de datos '{DB_PATH}' lista con esquema 001_bookings_ical_channel_sync.")


if __name__ == "__main__":
    init_db(reset=True)
