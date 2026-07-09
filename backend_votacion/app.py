import os
from flask import Flask, request, jsonify
from flask_cors import CORS
from database import get_db_connection
import crypto_utils
from datetime import datetime, timedelta
from dotenv import load_dotenv

# Cargamos el archivo .env
load_dotenv()

# --- CONFIGURACIÓN DE LA ELECCIÓN DINÁMICA ---
# Leemos del .env, si no existe por defecto será 1 minuto
DURACION_ELECCION_MINUTOS = int(os.getenv("DURACION_ELECCION_MINUTOS", 1))
FECHA_CIERRE = None  

def eleccion_activa():
    global FECHA_CIERRE
    if FECHA_CIERRE is None:
        FECHA_CIERRE = datetime.now() + timedelta(minutes=DURACION_ELECCION_MINUTOS)
    return datetime.now() < FECHA_CIERRE

app = Flask(__name__)
CORS(app) 

@app.route('/estado-eleccion', methods=['GET'])
def estado_eleccion():
    """El frontend consultará este endpoint para sincronizar su temporizador"""
    
    # 1. Llamamos a eleccion_activa() PRIMERO. 
    # Esto asegura que si FECHA_CIERRE era None, ahora se inicialice con la fecha real.
    activa = eleccion_activa()
    
    # 2. Ahora que FECHA_CIERRE está garantizada, hacemos la matemática
    ahora = datetime.now()
    tiempo_restante = (FECHA_CIERRE - ahora).total_seconds()
    
    return jsonify({
        "activa": activa,
        "tiempo_restante_segundos": max(0, int(tiempo_restante))
    }), 200

@app.route('/verificar-dni/<dni_plano>', methods=['GET'])
def verificar_dni(dni_plano):
    """Verifica si un DNI ya está en la base de datos sin alterar nada"""
    dni_hasheado = crypto_utils.hash_dni(dni_plano)
    conn = get_db_connection()
    cursor = conn.cursor()
    
    try:
        cursor.execute("SELECT ha_votado FROM padron.usuarios WHERE dni = %s;", (dni_hasheado,))
        usuario = cursor.fetchone()
        
        if usuario:
            return jsonify({"registrado": True, "ha_votado": usuario['ha_votado']}), 200
        return jsonify({"registrado": False}), 200
    finally:
        cursor.close()
        conn.close()

@app.route('/llave-publica', methods=['GET'])
def obtener_llave_servidor():
    """Entrega la llave pública de la Autoridad Electoral a React"""
    llave_pub = crypto_utils.obtener_llave_publica_servidor() 
    
    return jsonify({
        "status": "success",
        "llave_publica": llave_pub
    }), 200

@app.route('/registro', methods=['POST'])
def registrar_votante():
    """Recibe DNI y Llave Pública desde React, hashea el DNI y los guarda en el padrón"""
    data = request.json
    dni_plano = data.get('dni')
    llave_publica = data.get('llave_publica')

    if not dni_plano or not llave_publica:
        return jsonify({"error": "DNI y llave pública son requeridos"}), 400

    dni_hasheado = crypto_utils.hash_dni(dni_plano)
    conn = get_db_connection()
    cursor = conn.cursor()

    try:
        cursor.execute(
            "INSERT INTO padron.usuarios (dni, llave_publica) VALUES (%s, %s) RETURNING id;",
            (dni_hasheado, llave_publica)
        )
        conn.commit()
        return jsonify({"status": "success", "mensaje": "Usuario registrado exitosamente"}), 201
    
    except Exception as e:
        conn.rollback()
        return jsonify({"error": "El usuario ya está registrado o hubo un error"}), 400
    
    finally:
        cursor.close()
        conn.close()

@app.route('/votar', methods=['POST'])
def recibir_voto():
    """
    Recibe el voto cifrado, aplica hashing al DNI para validar la identidad en el padrón,
    verifica la firma digital RSA-PSS y guarda el criptograma de forma anónima en la urna.
    """
    if not eleccion_activa():
        return jsonify({"error": "La elección ha finalizado"}), 403
    
    data = request.json
    dni_plano = data.get('dni')  
    firma = data.get('firma')    
    
    voto_cifrado = data.get('voto_cifrado')
    llave_sim_cifrada = data.get('llave_sim_cifrada')
    nonce = data.get('nonce')

    if not dni_plano:
        return jsonify({"error": "DNI requerido"}), 400

    dni_hasheado = crypto_utils.hash_dni(dni_plano)
    conn = get_db_connection()
    cursor = conn.cursor()

    try:
        cursor.execute(
            "SELECT llave_publica, ha_votado FROM padron.usuarios WHERE dni = %s;", 
            (dni_hasheado,)
        )
        usuario = cursor.fetchone()

        if not usuario:
            return jsonify({"error": "Votante no empadronado"}), 404
        
        if usuario['ha_votado']:
            return jsonify({"error": "Este elector ya emitió su voto"}), 403

        es_valida = crypto_utils.verificar_firma_rsa_pss(
            llave_publica_pem_cliente=usuario['llave_publica'], 
            firma_base64=firma, 
            datos_firmados_texto=voto_cifrado 
        )

        if not es_valida:
            return jsonify({"error": "Firma digital inválida o voto alterado"}), 401

        cursor.execute(
            "UPDATE padron.usuarios SET ha_votado = TRUE WHERE dni = %s;", 
            (dni_hasheado,)
        )
        
        cursor.execute(
            """
            INSERT INTO escrutinio.urna_digital (voto_cifrado, llave_simetrica_cifrada, nonce) 
            VALUES (%s, %s, %s);
            """,
            (voto_cifrado.encode('utf-8'), llave_sim_cifrada.encode('utf-8'), nonce.encode('utf-8'))
        )

        conn.commit()
        return jsonify({"status": "success", "mensaje": "Voto registrado de manera segura y anónima"}), 200

    except Exception as e:
        conn.rollback()
        return jsonify({"error": str(e)}), 500
    
    finally:
        cursor.close()
        conn.close()

@app.route('/escrutinio', methods=['GET'])
def realizar_escrutinio():
    """Recorre la urna digital, desencripta los votos y entrega el conteo final"""
    
    # ¡CORRECCIÓN AQUÍ!
    # Solo bloqueamos si la elección SIGUE activa.
    if eleccion_activa():
        return jsonify({"error": "La urna aún está abierta. Escrutinio bloqueado."}), 403

    conn = get_db_connection()
    cursor = conn.cursor()

    try:
        cursor.execute("SELECT voto_cifrado, llave_simetrica_cifrada, nonce FROM escrutinio.urna_digital;")
        votos_en_urna = cursor.fetchall()

        conteo_resultados = {}

        for voto_data in votos_en_urna:
            voto_real = crypto_utils.desencriptar_voto_hibrido(
                voto_cifrado_bytes=bytes(voto_data['voto_cifrado']),
                llave_sim_cifrada_bytes=bytes(voto_data['llave_simetrica_cifrada']),
                nonce_bytes=bytes(voto_data['nonce'])
            )

            if voto_real:
                conteo_resultados[voto_real] = conteo_resultados.get(voto_real, 0) + 1

        return jsonify({
            "status": "success",
            "mensaje": "Escrutinio realizado con éxito",
            "resultados": conteo_resultados
        }), 200

    except Exception as e:
        return jsonify({"error": str(e)}), 500
    finally:
        cursor.close()
        conn.close()

if __name__ == '__main__':
    app.run(debug=True, port=5000)