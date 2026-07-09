import os
import base64
from cryptography.hazmat.primitives.asymmetric import rsa, padding
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes
import hashlib
from dotenv import load_dotenv

load_dotenv()

def hash_dni(dni: str) -> str:
    """
    Recibe el DNI en texto plano y retorna su hash SHA-256 en formato hexadecimal.
    Esto protege la identidad del votante en la base de datos.
    """
    # Eliminamos espacios en blanco por si acaso y aplicamos SHA-256
    return hashlib.sha256(dni.strip().encode('utf-8')).hexdigest()

PRIV_KEY_PATH = os.getenv("SERVER_PRIVATE_KEY_PATH", "server_private.pem")
PUB_KEY_PATH = os.getenv("SERVER_PUBLIC_KEY_PATH", "server_public.pem")

def generar_llaves_servidor_si_no_existen():
    """Genera el par de llaves RSA del servidor si es la primera vez que corre."""
    if os.path.exists(PRIV_KEY_PATH) and os.path.exists(PUB_KEY_PATH):
        return

    # Generamos llave privada RSA de 2048 bits
    private_key = rsa.generate_private_key(
        public_exponent=65537,
        key_size=2048,
    )
    
    # Guardamos llave privada en archivo PEM
    with open(PRIV_KEY_PATH, "wb") as f:
        f.write(private_key.private_bytes(
            encoding=serialization.Encoding.PEM,
            format=serialization.PrivateFormat.PKCS8,
            encryption_algorithm=serialization.NoEncryption() # En prod, esto llevaría contraseña
        ))

    # Guardamos llave pública en archivo PEM
    public_key = private_key.public_key()
    with open(PUB_KEY_PATH, "wb") as f:
        f.write(public_key.public_bytes(
            encoding=serialization.Encoding.PEM,
            format=serialization.PublicFormat.SubjectPublicKeyInfo
        ))
    print("Llaves del servidor generadas exitosamente.")

def obtener_llave_publica_servidor():
    """Lee y retorna la llave pública del servidor en formato texto (PEM)."""
    generar_llaves_servidor_si_no_existen()
    with open(PUB_KEY_PATH, "r") as f:
        return f.read()

def verificar_firma_rsa_pss(llave_publica_pem_cliente, firma_base64, datos_firmados_texto):
    """
    Verifica que la firma RSA-PSS provenga del dueño de la llave pública.
    """
    try:
        # 1. Reconstruir la llave pública del cliente desde el string PEM guardado en DB
        llave_publica = serialization.load_pem_public_key(
            llave_publica_pem_cliente.encode('utf-8')
        )

        # 2. Decodificar la firma que llega desde React en Base64 a bytes crudos
        firma_bytes = base64.b64decode(firma_base64)
        
        # 3. Convertir los datos que fueron firmados a bytes
        datos_bytes = datos_firmados_texto.encode('utf-8')

        # 4. Verificar matemáticamente usando RSA-PSS y SHA-256
        llave_publica.verify(
            firma_bytes,
            datos_bytes,
            padding.PSS(
                mgf=padding.MGF1(hashes.SHA256()),
                salt_length=padding.PSS.MAX_LENGTH
            ),
            hashes.SHA256()
        )
        # Si no lanza excepción, la firma es auténtica e inalterada [cite: 25]
        return True 

    except InvalidSignature:
        print("Error: La firma digital es inválida.")
        return False
    except Exception as e:
        print(f"Error procesando la criptografía: {e}")
        return False

def desencriptar_voto_hibrido(voto_cifrado_bytes, llave_sim_cifrada_bytes, nonce_bytes):
    try:
        # 1. DECODIFICACIÓN BASE64
        voto_raw = base64.b64decode(voto_cifrado_bytes)
        llave_sim_raw = base64.b64decode(llave_sim_cifrada_bytes)
        nonce_raw = base64.b64decode(nonce_bytes)

        # 2. SEPARACIÓN DEL TAG (Los últimos 16 bytes generados por la Web Crypto API)
        tag = voto_raw[-16:]
        ciphertext = voto_raw[:-16]

        # 3. Cargar la llave privada del servidor
        with open(PRIV_KEY_PATH, "rb") as f:
            private_key = serialization.load_pem_private_key(f.read(), password=None)

        # 4. Desencriptar la llave simétrica usando RSA-OAEP
        llave_simetrica = private_key.decrypt(
            llave_sim_raw,
            padding.OAEP(
                mgf=padding.MGF1(algorithm=hashes.SHA256()),
                algorithm=hashes.SHA256(),
                label=None
            )
        )

        # 5. Desencriptar con AES-GCM pasando el TAG explícitamente
        cipher = Cipher(algorithms.AES(llave_simetrica), modes.GCM(nonce_raw, tag))
        decryptor = cipher.decryptor()
        
        # Usamos el ciphertext limpio (sin el tag)
        voto_bytes = decryptor.update(ciphertext) + decryptor.finalize()
        return voto_bytes.decode('utf-8') 

    except Exception as e:
        print(f"Error en la desencriptación de la urna: {e}")
        return None

# Inicializamos las llaves al cargar el módulo
generar_llaves_servidor_si_no_existen()