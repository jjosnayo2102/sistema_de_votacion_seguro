import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import TarjetaCandidato from '../components/TarjetaCandidato';
import { generarPaqueteVoto } from '../services/crypto';

// Lista simulada de candidatos
const CANDIDATOS = [
    { id: '1', nombre: 'Candidato A', partido: 'Partido Innovación' },
    { id: '2', nombre: 'Candidato B', partido: 'Frente Tecnológico' },
    { id: '0', nombre: 'Voto en Blanco', partido: 'Ninguno' }
];

export default function Votacion() {
    const [candidatoId, setCandidatoId] = useState<string | null>(null);
    const [archivoPem, setArchivoPem] = useState<File | null>(null);
    const [mensaje, setMensaje] = useState('');
    const [cargando, setCargando] = useState(false);
    
    const navigate = useNavigate();
    const dniElector = sessionStorage.getItem('elector_dni');

    useEffect(() => {
        // Protección de ruta: si no hay DNI en memoria, regresa al login
        if (!dniElector) {
            navigate('/auth');
        }
    }, [dniElector, navigate]);

    const handleArchivo = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files.length > 0) {
            setArchivoPem(e.target.files[0]);
        }
    };

    const handleVotar = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        
        if (!candidatoId || !archivoPem || !dniElector) {
            setMensaje('Debes seleccionar un candidato y subir tu llave privada.');
            return;
        }

        setCargando(true);
        setMensaje('Cifrando y firmando tu voto localmente...');

        try {
            const respServidor = await axios.get('http://localhost:5000/llave-publica');
            const llavePublicaServidor = respServidor.data.llave_publica;
            const pemText = await archivoPem.text();
            
            // Si el archivo PEM está corrupto o no es RSA, esto lanzará un error
            const paqueteCifrado = await generarPaqueteVoto(candidatoId, pemText, llavePublicaServidor);

            await axios.post('http://localhost:5000/votar', {
                dni: dniElector,
                firma: paqueteCifrado.firma,
                voto_cifrado: paqueteCifrado.votoCifrado,
                llave_sim_cifrada: paqueteCifrado.llaveSimCifrada,
                nonce: paqueteCifrado.nonce
            });

            // Voto exitoso: limpiamos sesión y vamos a resultados
            sessionStorage.removeItem('elector_dni');
            navigate('/resultados', { state: { mensajeExito: '¡Tu voto ha sido registrado y encriptado con éxito!' } });

        } catch (error: any) {
            console.error(error);
            
            // 1. Error de archivo PEM inválido (Error interno del navegador)
            if (error.name === "OperationError" || error.name === "DataError") {
                setMensaje("El archivo .pem es inválido, está corrupto o no corresponde a una llave RSA-PSS.");
                setCargando(false);
                return;
            }

            // 2. Errores del Backend (Flask)
            const errorBackend = error.response?.data?.error;
            
            if (errorBackend === "Este elector ya emitió su voto") {
                sessionStorage.removeItem('elector_dni');
                navigate('/resultados', { state: { mensajeError: 'No puedes volver a votar. Tu voto ya fue registrado anteriormente.' } });
            } else if (errorBackend === "Votante no empadronado") {
                sessionStorage.removeItem('elector_dni');
                alert("Este DNI no está registrado en el padrón. Por favor, empadrónate primero.");
                navigate('/auth');
            } else if (errorBackend === "Firma digital inválida o voto alterado") {
                setMensaje("Firma inválida: El archivo .pem subido no pertenece al DNI ingresado.");
            } else {
                setMensaje(errorBackend || 'Error crítico de conexión con la Autoridad Electoral.');
            }
        } finally {
            if (cargando) setCargando(false);
        }
    };

    return (
        <div style={{ padding: '2rem', maxWidth: '800px', margin: '0 auto', fontFamily: 'sans-serif' }}>
            <h2>Urna Digital Segura</h2>
            <p>Elector ID: <strong>{dniElector}</strong></p>
            
            <form onSubmit={handleVotar}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem', marginBottom: '2rem' }}>
                    {CANDIDATOS.map(c => (
                        <TarjetaCandidato 
                            key={c.id}
                            id={c.id}
                            nombre={c.nombre}
                            partido={c.partido}
                            seleccionado={candidatoId === c.id}
                            onSelect={setCandidatoId}
                        />
                    ))}
                </div>

                <div style={{ padding: '1.5rem', backgroundColor: '#f8f9fa', borderRadius: '8px', marginBottom: '1rem' }}>
                    <h3>Firma Digital</h3>
                    <p style={{ fontSize: '0.9rem', color: '#666' }}>Sube tu archivo .pem para firmar tu voto. La llave nunca saldrá de tu navegador.</p>
                    <input 
                        type="file" 
                        accept=".pem" 
                        onChange={handleArchivo}
                        required
                    />
                </div>

                <button type="submit" disabled={cargando || !candidatoId || !archivoPem} style={{ width: '100%', padding: '1rem', fontSize: '1.1rem', backgroundColor: '#28a745', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>
                    {cargando ? 'Procesando Criptografía...' : 'Emitir Voto Seguro'}
                </button>
            </form>

            {mensaje && <div style={{ marginTop: '1rem', padding: '1rem', backgroundColor: '#e2e8f0' }}>{mensaje}</div>}
        </div>
    );
}