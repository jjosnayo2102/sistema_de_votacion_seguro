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
            
            // REDIRECCIÓN INTELIGENTE: Si ya votó, lo mandamos a los resultados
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
        <div style={{ padding: '2rem', maxWidth: '450px', margin: '0 auto', fontFamily: 'sans-serif' }}>
            <h2 style={{ textAlign: 'center', color: '#333' }}>Sistema Electoral Seguro</h2>
            
            <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.5rem', backgroundColor: '#f1f1f1', padding: '0.5rem', borderRadius: '8px' }}>
                <button 
                    onClick={() => setModoRegistro(true)} 
                    style={{ flex: 1, padding: '0.5rem', border: 'none', borderRadius: '4px', backgroundColor: modoRegistro ? '#007bff' : 'transparent', color: modoRegistro ? 'white' : 'black', cursor: 'pointer' }}
                >
                    Empadronarse
                </button>
                <button 
                    onClick={() => setModoRegistro(false)} 
                    style={{ flex: 1, padding: '0.5rem', border: 'none', borderRadius: '4px', backgroundColor: !modoRegistro ? '#007bff' : 'transparent', color: !modoRegistro ? 'white' : 'black', cursor: 'pointer' }}
                >
                    Ingresar a Votar
                </button>
            </div>

            <form onSubmit={modoRegistro ? handleRegistro : handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                
                {!modoRegistro && (
                    <div style={{ fontSize: '0.9rem', color: '#666', backgroundColor: '#e9ecef', padding: '0.75rem', borderRadius: '4px' }}>
                        <strong>Nota de Seguridad:</strong> Identifícate con tu DNI para acceder a la cabina. Tu llave privada (.pem) te será solicitada en el siguiente paso para firmar tu voto.
                    </div>
                )}

                <div>
                    <label style={{ fontWeight: 'bold' }}>Ingresa tu DNI:</label>
                    <input 
                        type="text" 
                        value={dni} 
                        onChange={(e) => setDni(e.target.value.replace(/\D/g, ''))}
                        required 
                        maxLength={8}
                        minLength={8}
                        style={{ width: '100%', padding: '0.75rem', marginTop: '0.5rem', borderRadius: '4px', border: '1px solid #ccc', boxSizing: 'border-box' }}
                        placeholder="Ej. 12345678"
                    />
                </div>
                
                <button type="submit" disabled={cargando} style={{ padding: '1rem', backgroundColor: '#28a745', color: 'white', border: 'none', borderRadius: '4px', fontWeight: 'bold', cursor: cargando ? 'not-allowed' : 'pointer' }}>
                    {cargando ? 'Procesando...' : (modoRegistro ? 'Empadronarme y Obtener Llave' : 'Acceder a la Cabina')}
                </button>
            </form>

            {/* BOTÓN PÚBLICO PARA VER RESULTADOS */}
            <div style={{ marginTop: '2rem', borderTop: '1px solid #ddd', paddingTop: '1.5rem' }}>
                <button 
                    type="button" 
                    onClick={() => navigate('/resultados')} 
                    style={{ width: '100%', padding: '0.75rem', backgroundColor: '#6c757d', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold' }}
                >
                    📊 Ver Estado de la Elección y Resultados
                </button>
            </div>

            {mensaje && (
                <div style={{ marginTop: '1.5rem', padding: '1rem', backgroundColor: '#e2e8f0', borderRadius: '4px', textAlign: 'center' }}>
                    {mensaje}
                </div>
            )}
        </div>
    );
}