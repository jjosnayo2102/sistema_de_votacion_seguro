import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import TarjetaCandidato from '../components/TarjetaCandidato';
import { generarPaqueteVoto } from '../services/crypto';

const CANDIDATOS = [
    { id: '1', nombre: 'Keiko Fujimori', partido: 'Fuerza Popular', imagen: '/candidato1.jpg' },
    { id: '2', nombre: 'Roberto Sanchez', partido: 'Juntos por el Perú', imagen: '/candidato2.jpg' },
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
            
            const paqueteCifrado = await generarPaqueteVoto(candidatoId, pemText, llavePublicaServidor);

            await axios.post('http://localhost:5000/votar', {
                dni: dniElector,
                firma: paqueteCifrado.firma,
                voto_cifrado: paqueteCifrado.votoCifrado,
                llave_sim_cifrada: paqueteCifrado.llaveSimCifrada,
                nonce: paqueteCifrado.nonce
            });

            sessionStorage.removeItem('elector_dni');
            navigate('/resultados', { state: { mensajeExito: '¡Tu voto ha sido registrado y encriptado con éxito!' } });

        } catch (error: any) {
            console.error(error);
            setCargando(false);
            
            if (error.name === "OperationError" || error.name === "DataError") {
                setMensaje("El archivo .pem es inválido, está corrupto o no corresponde a una llave RSA-PSS.");
                return;
            }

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
        }
    };

    return (
        <div className="min-h-screen bg-slate-50 py-12 px-4 sm:px-6 lg:px-8">
            <div className="max-w-4xl mx-auto space-y-8">
                
                <div className="text-center space-y-2">
                    <h2 className="text-4xl font-extrabold text-slate-900 tracking-tight">Urna Digital Segura</h2>
                    <p className="text-lg text-slate-500">
                        Elector ID: <span className="font-semibold text-slate-700 bg-slate-200 px-3 py-1 rounded-full">{dniElector}</span>
                    </p>
                </div>
                
                <form onSubmit={handleVotar} className="bg-white shadow-xl shadow-slate-200/50 rounded-3xl p-8 space-y-10 border border-slate-100">
                    
                    <div className="space-y-4">
                        <h3 className="text-2xl font-semibold text-slate-800 text-center">Selecciona tu Candidato</h3>
                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6">
                            {CANDIDATOS.map(c => (
                                <TarjetaCandidato 
                                    key={c.id}
                                    id={c.id}
                                    nombre={c.nombre}
                                    partido={c.partido}
                                    imagen={c.imagen}
                                    seleccionado={candidatoId === c.id}
                                    onSelect={setCandidatoId}
                                />
                            ))}
                        </div>
                    </div>

                    <div className="bg-slate-50 rounded-2xl p-6 border border-slate-200 flex flex-col md:flex-row items-center gap-6">
                        <div className="flex-1 space-y-2 text-center md:text-left">
                            <h3 className="text-xl font-bold text-slate-800">Firma Digital</h3>
                            <p className="text-sm text-slate-500 leading-relaxed">
                                Sube tu archivo <code className="bg-slate-200 px-1.5 py-0.5 rounded text-slate-700">.pem</code> para firmar tu voto. La llave nunca saldrá de tu navegador.
                            </p>
                        </div>
                        <div className="w-full md:w-auto">
                            <label className="block w-full cursor-pointer bg-white border-2 border-dashed border-slate-300 hover:border-blue-500 hover:bg-blue-50 transition-colors rounded-xl p-4 text-center">
                                <span className="text-sm font-medium text-slate-600 block mb-2">
                                    {archivoPem ? archivoPem.name : "Seleccionar archivo .pem"}
                                </span>
                                <input 
                                    type="file" 
                                    accept=".pem" 
                                    onChange={handleArchivo}
                                    required
                                    className="hidden"
                                />
                                <span className="inline-block bg-slate-200 text-slate-700 text-xs font-semibold px-3 py-1.5 rounded-lg hover:bg-slate-300 transition-colors">Examinar</span>
                            </label>
                        </div>
                    </div>

                    <button 
                        type="submit" 
                        disabled={cargando || !candidatoId || !archivoPem} 
                        className={`w-full py-4 px-6 text-lg font-bold rounded-2xl shadow-lg transition-all duration-300 ${
                            cargando || !candidatoId || !archivoPem 
                                ? 'bg-slate-300 text-slate-500 cursor-not-allowed shadow-none' 
                                : 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white hover:from-blue-700 hover:to-indigo-700 hover:shadow-xl hover:-translate-y-1'
                        }`}
                    >
                        {cargando ? (
                            <span className="flex items-center justify-center gap-3">
                                <svg className="animate-spin h-5 w-5 text-slate-500" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                </svg>
                                Procesando Criptografía...
                            </span>
                        ) : 'Emitir Voto Seguro'}
                    </button>
                </form>

                {mensaje && (
                    <div className="bg-red-50 border-l-4 border-red-500 p-4 rounded-r-lg shadow-sm">
                        <div className="flex">
                            <div className="flex-shrink-0">
                                <svg className="h-5 w-5 text-red-400" viewBox="0 0 20 20" fill="currentColor">
                                    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
                                </svg>
                            </div>
                            <div className="ml-3">
                                <p className="text-sm text-red-700">{mensaje}</p>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}