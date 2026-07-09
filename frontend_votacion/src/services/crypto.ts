export function bufferToBase64(buffer: ArrayBuffer): string {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) {
        binary += String.fromCharCode(bytes[i]);
    }
    return window.btoa(binary);
}

export function formatPEM(base64String: string, type: string): string {
    const header = `-----BEGIN ${type}-----\n`;
    const footer = `\n-----END ${type}-----`;
    const body = base64String.match(/.{1,64}/g)?.join('\n') || base64String;
    return header + body + footer;
}

export async function generarParDeLlavesRSA() {
    const keyPair = await window.crypto.subtle.generateKey(
        {
            name: "RSA-PSS",
            modulusLength: 2048,
            publicExponent: new Uint8Array([1, 0, 1]),
            hash: "SHA-256",
        },
        true,
        ["sign", "verify"]
    );

    const publicBuffer = await window.crypto.subtle.exportKey("spki", keyPair.publicKey);
    const publicKeyPEM = formatPEM(bufferToBase64(publicBuffer), "PUBLIC KEY");

    const privateBuffer = await window.crypto.subtle.exportKey("pkcs8", keyPair.privateKey);
    const privateKeyPEM = formatPEM(bufferToBase64(privateBuffer), "PRIVATE KEY");

    return { publicKeyPEM, privateKeyPEM };
}

export function descargarArchivoPEM(contenido: string, nombreArchivo: string) {
    const blob = new Blob([contenido], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = nombreArchivo;
    a.click();
    URL.revokeObjectURL(url);
}

// --- FUNCIONES AUXILIARES PARA TRANSFORMAR FORMATOS ---

function base64ToBuffer(base64: string): ArrayBuffer {
    const binaryString = window.atob(base64);
    const bytes = new Uint8Array(binaryString.length);
    for (let i = 0; i < binaryString.length; i++) {
        bytes[i] = binaryString.charCodeAt(i);
    }
    return bytes.buffer;
}

function pemToBuffer(pem: string, type: string): ArrayBuffer {
    // Limpiamos los headers del PEM para quedarnos solo con el base64 puro
    const base64 = pem.replace(`-----BEGIN ${type}-----`, '')
                      .replace(`-----END ${type}-----`, '')
                      .replace(/\s/g, '');
    return base64ToBuffer(base64);
}

// --- CIFRADO HÍBRIDO Y FIRMA ---

export async function generarPaqueteVoto(votoStr: string, pemPrivadoUsuario: string, pemPublicoServidor: string) {
    const encoder = new TextEncoder();

    // 1. Importar la llave pública del servidor (Para cifrado RSA-OAEP)
    const serverKeyBuffer = pemToBuffer(pemPublicoServidor, "PUBLIC KEY");
    const serverPublicKey = await window.crypto.subtle.importKey(
        "spki", serverKeyBuffer, { name: "RSA-OAEP", hash: "SHA-256" }, false, ["encrypt"]
    );

    // 2. Importar la llave privada del usuario (Para firma RSA-PSS)
    const userKeyBuffer = pemToBuffer(pemPrivadoUsuario, "PRIVATE KEY");
    const userPrivateKey = await window.crypto.subtle.importKey(
        "pkcs8", userKeyBuffer, { name: "RSA-PSS", hash: "SHA-256" }, false, ["sign"]
    );

    // 3. Crear una llave simétrica efímera (AES-GCM de 256 bits)
    const aesKey = await window.crypto.subtle.generateKey(
        { name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]
    );

    // 4. Cifrar el Voto con AES-GCM
    const iv = window.crypto.getRandomValues(new Uint8Array(12)); // Nonce único
    const votoBuffer = encoder.encode(votoStr);
    const votoCifradoBuffer = await window.crypto.subtle.encrypt(
        { name: "AES-GCM", iv: iv }, aesKey, votoBuffer
    );

    // 5. Cifrar la llave AES con la llave pública RSA del servidor
    const aesKeyRaw = await window.crypto.subtle.exportKey("raw", aesKey);
    const llaveSimCifradaBuffer = await window.crypto.subtle.encrypt(
        { name: "RSA-OAEP" }, serverPublicKey, aesKeyRaw
    );

    // 6. Preparar los datos en Base64
    const votoCifradoB64 = bufferToBase64(votoCifradoBuffer);
    const llaveSimCifradaB64 = bufferToBase64(llaveSimCifradaBuffer);
    const nonceB64 = bufferToBase64(iv.buffer);

    // 7. Firmar el voto cifrado con la llave privada del usuario (Firma digital para autenticidad)
    // Firmamos solo el votoCifradoB64 para que el backend lo verifique fácilmente como texto
    const datosAFirmar = encoder.encode(votoCifradoB64);
    const firmaBuffer = await window.crypto.subtle.sign(
        { name: "RSA-PSS", saltLength: 32 }, userPrivateKey, datosAFirmar
    );
    const firmaB64 = bufferToBase64(firmaBuffer);

    return {
        votoCifrado: votoCifradoB64,
        llaveSimCifrada: llaveSimCifradaB64,
        nonce: nonceB64,
        firma: firmaB64
    };
}