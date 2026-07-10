import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { generarParDeLlavesRSA, descargarArchivoPEM } from '../services/crypto';

export default function Auth() {
    const [modoRegistro, setModoRegistro] = useState(true);
    const [dni, setDni] = useState('');
    const [mensaje, setMensaje] = useState('');
    const [cargando, setCargando] = useState(false);
    
    const navigate = useNavigate();

    const handleRegistro = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setCargando(true);
        
        try {
            const verificacion = await axios.get(`http://localhost:5000/verificar-dni/${dni}`);
            if (verificacion.data.registrado) {
                setMensaje('Este DNI ya se encuentra empadronado.');
                setCargando(false);
                return; 
            }

            setMensaje('Generando llaves seguras...');
            const { publicKeyPEM, privateKeyPEM } = await generarParDeLlavesRSA();
            descargarArchivoPEM(privateKeyPEM, `llave_privada_${dni}.pem`);
            
            await axios.post('http://localhost:5000/registro', { dni: dni, llave_publica: publicKeyPEM });
            
            setMensaje('¡Registro exitoso! Guarda tu archivo .pem. Ahora puedes ingresar a votar.');
            setModoRegistro(false); 
        } catch (error: any) {
            setMensaje('Error de conexión con el servidor.');
        } finally {
            setCargando(false);
        }
    };

    const handleLogin = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setCargando(true);

        try {
            const verificacion = await axios.get(`http://localhost:5000/verificar-dni/${dni}`);
            
            if (!verificacion.data.registrado) {
                setMensaje('DNI no encontrado. Por favor, empadrónate primero.');
                return;
            }
            
            if (verificacion.data.ha_votado) {
                navigate('/resultados', { 
                    state: { mensajeExito: 'Ya emitiste tu voto anteriormente. Puedes esperar los resultados aquí.' } 
                });
                return;
            }

            sessionStorage.setItem('elector_dni', dni);
            navigate('/votar');
        } catch (error) {
            setMensaje('Error al verificar identidad.');
        } finally {
            setCargando(false);
        }
    };

    return (
        <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
            <div className="sm:mx-auto sm:w-full sm:max-w-md">
                <div className="flex justify-center mb-6 text-6xl">🗳️</div>
                <h2 className="text-center text-3xl font-extrabold text-slate-900">
                    Sistema Electoral Seguro
                </h2>
                <p className="mt-2 text-center text-sm text-slate-600">
                    Autenticación Criptográfica Descentralizada
                </p>
            </div>

            <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
                <div className="bg-white py-8 px-4 shadow-xl shadow-slate-200/50 sm:rounded-3xl sm:px-10 border border-slate-100">
                    
                    <div className="flex p-1 mb-8 bg-slate-100 rounded-xl">
                        <button 
                            onClick={() => setModoRegistro(true)} 
                            className={`flex-1 py-2.5 text-sm font-semibold rounded-lg transition-all duration-200 ${modoRegistro ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                        >
                            Empadronarse
                        </button>
                        <button 
                            onClick={() => setModoRegistro(false)} 
                            className={`flex-1 py-2.5 text-sm font-semibold rounded-lg transition-all duration-200 ${!modoRegistro ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                        >
                            Ingresar a Votar
                        </button>
                    </div>

                    <form onSubmit={modoRegistro ? handleRegistro : handleLogin} className="space-y-6">
                        
                        {!modoRegistro && (
                            <div className="bg-blue-50 border-l-4 border-blue-400 p-4 rounded-r-lg">
                                <div className="flex">
                                    <div className="flex-shrink-0">
                                        <svg className="h-5 w-5 text-blue-400" viewBox="0 0 20 20" fill="currentColor">
                                            <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
                                        </svg>
                                    </div>
                                    <div className="ml-3">
                                        <p className="text-xs text-blue-700">
                                            Identifícate con tu DNI para acceder a la cabina. Tu llave privada <code className="bg-blue-100 px-1 rounded">.pem</code> te será solicitada en el siguiente paso.
                                        </p>
                                    </div>
                                </div>
                            </div>
                        )}

                        <div>
                            <label htmlFor="dni" className="block text-sm font-medium text-slate-700">
                                Documento Nacional de Identidad
                            </label>
                            <div className="mt-1">
                                <input 
                                    id="dni"
                                    type="text" 
                                    value={dni} 
                                    onChange={(e) => setDni(e.target.value.replace(/\D/g, ''))}
                                    required 
                                    maxLength={8}
                                    minLength={8}
                                    placeholder="Ej. 12345678"
                                    className="appearance-none block w-full px-4 py-3 border border-slate-300 rounded-xl shadow-sm placeholder-slate-400 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm transition-colors"
                                />
                            </div>
                        </div>
                        
                        <button 
                            type="submit" 
                            disabled={cargando} 
                            className={`w-full flex justify-center py-3 px-4 border border-transparent rounded-xl shadow-sm text-sm font-bold text-white transition-all duration-200 ${cargando ? 'bg-slate-400 cursor-not-allowed' : 'bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 hover:shadow-lg'}`}
                        >
                            {cargando ? (
                                <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                </svg>
                            ) : (modoRegistro ? 'Empadronarme y Obtener Llave' : 'Acceder a la Cabina')}
                        </button>
                    </form>

                    {mensaje && (
                        <div className={`mt-6 p-4 rounded-xl text-sm text-center font-medium ${mensaje.includes('exitoso') ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-slate-100 text-slate-700 border border-slate-200'}`}>
                            {mensaje}
                        </div>
                    )}

                    <div className="mt-8">
                        <div className="relative">
                            <div className="absolute inset-0 flex items-center">
                                <div className="w-full border-t border-slate-200" />
                            </div>
                            <div className="relative flex justify-center text-sm">
                                <span className="px-2 bg-white text-slate-500">¿Acceso Público?</span>
                            </div>
                        </div>

                        <div className="mt-6">
                            <button 
                                type="button" 
                                onClick={() => navigate('/resultados')} 
                                className="w-full flex justify-center items-center py-3 px-4 border-2 border-slate-200 rounded-xl shadow-sm text-sm font-bold text-slate-600 bg-white hover:bg-slate-50 hover:border-slate-300 transition-all duration-200"
                            >
                                <span className="mr-2">📊</span> Ver Estado de la Elección
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}