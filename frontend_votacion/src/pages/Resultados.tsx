import { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import axios from 'axios';

export default function Resultados() {
    const location = useLocation();
    const navigate = useNavigate();
    
    // Capturamos los mensajes que enviamos desde Votacion.tsx
    const mensajeExito = location.state?.mensajeExito;
    const mensajeError = location.state?.mensajeError;

    // 1. Inicializamos en null para no mostrar un tiempo falso mientras carga
    const [tiempoRestante, setTiempoRestante] = useState<number | null>(null);
    const [escrutinio, setEscrutinio] = useState<Record<string, number> | null>(null);
    const [cargandoResultados, setCargandoResultados] = useState(false);
    const [errorEscrutinio, setErrorEscrutinio] = useState('');

    useEffect(() => {
        // Función para pedir el tiempo (la sacamos del setInterval para poder llamarla inmediatamente)
        const fetchTiempo = async () => {
            if (cargandoResultados || escrutinio) return;
            try {
                const resp = await axios.get('http://localhost:5000/estado-eleccion');
                setTiempoRestante(resp.data.tiempo_restante_segundos);
                
                if (!resp.data.activa && !escrutinio && !cargandoResultados) {
                    realizarEscrutinio();
                }
            } catch (error) {
                console.error("Error sincronizando reloj:", error);
            }
        };

        // Hacemos una llamada inmediata al montar el componente
        fetchTiempo();

        // Luego mantenemos el intervalo cada 1 segundo
        const intervalId = setInterval(fetchTiempo, 1000);

        return () => clearInterval(intervalId);
    }, [cargandoResultados, escrutinio]);

    const realizarEscrutinio = async () => {
        setCargandoResultados(true);
        try {
            const resp = await axios.get('http://localhost:5000/escrutinio');
            setEscrutinio(resp.data.resultados);
        } catch (error: any) {
            setErrorEscrutinio('Error al desencriptar la urna. El servidor no responde.');
        } finally {
            setCargandoResultados(false);
        }
    };

    // Función para convertir los segundos totales a formato MM:SS
    const formatTime = (segundosTotales: number) => {
        const m = Math.floor(segundosTotales / 60);
        const s = segundosTotales % 60;
        return `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
    };

    return (
        <div style={{ padding: '2rem', maxWidth: '600px', margin: '0 auto', fontFamily: 'sans-serif', textAlign: 'center' }}>
            
            {mensajeExito && (
                <div style={{ backgroundColor: '#d4edda', color: '#155724', padding: '1rem', borderRadius: '8px', marginBottom: '2rem' }}>
                    ✅ {mensajeExito}
                </div>
            )}
            
            {mensajeError && (
                <div style={{ backgroundColor: '#f8d7da', color: '#721c24', padding: '1rem', borderRadius: '8px', marginBottom: '2rem' }}>
                    🚨 {mensajeError}
                </div>
            )}

            <h2>Centro de Escrutinio</h2>

            {/* 2. Mostramos un estado de carga mientras recibimos el tiempo real del backend */}
            {tiempoRestante === null ? (
                <div style={{ marginTop: '3rem', color: '#666' }}>
                    <p>Sincronizando reloj con el servidor...</p>
                </div>
            ) : tiempoRestante > 0 ? (
                <div style={{ margin: '3rem 0' }}>
                    {/* 3. Se agregó marginBottom al párrafo para separarlo del reloj */}
                    <p style={{ color: '#666', fontSize: '1.1rem', marginBottom: '1.5rem' }}>
                        Las urnas aún están abiertas. El recuento de votos cifrados comenzará en:
                    </p>
                    {/* 4. Se agregó lineHeight: '1' para evitar que la altura de la fuente colapse el texto superior */}
                    <div style={{ fontSize: '4rem', fontWeight: 'bold', color: '#007bff', lineHeight: '1' }}>
                        {formatTime(tiempoRestante)}
                    </div>
                </div>
            ) : (
                <div style={{ marginTop: '2rem' }}>
                    {cargandoResultados ? (
                        <p>Desencriptando la urna digital con la llave privada del servidor...</p>
                    ) : escrutinio ? (
                        <div>
                            <h3 style={{ color: '#28a745', marginBottom: '1.5rem' }}>¡Resultados Oficiales!</h3>
<div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', textAlign: 'left' }}>
    {(() => {
        // Encontramos la cantidad máxima de votos para calcular el 100% de la barra más ancha
        const maxVotos = Math.max(...Object.values(escrutinio));
        
        // Convertimos el objeto en un arreglo y lo ordenamos de mayor a menor cantidad de votos
        const resultadosOrdenados = Object.entries(escrutinio).sort((a, b) => b[1] - a[1]);

        return resultadosOrdenados.map(([candidatoId, cantidad]) => {
            // Regla de 3 simple para el ancho de la barra
            const porcentaje = maxVotos === 0 ? 0 : (cantidad / maxVotos) * 100;
            
            return (
                <div key={candidatoId} style={{ width: '100%' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.4rem', fontWeight: 'bold', color: '#444' }}>
                        <span>Candidato ID: {candidatoId}</span>
                        <span>{cantidad} {cantidad === 1 ? 'voto' : 'votos'}</span>
                    </div>
                    {/* Contenedor gris de fondo */}
                    <div style={{ width: '100%', backgroundColor: '#e9ecef', borderRadius: '6px', height: '28px', overflow: 'hidden' }}>
                        {/* Barra azul de progreso */}
                        <div style={{ 
                            width: `${porcentaje}%`, 
                            backgroundColor: '#007bff', 
                            height: '100%', 
                            transition: 'width 1.5s ease-out' // Animación suave al cargar
                        }}></div>
                    </div>
                </div>
            );
        });
    })()}
</div>
                        </div>
                    ) : (
                        <p style={{ color: 'red' }}>{errorEscrutinio}</p>
                    )}
                </div>
            )}

            <button 
                onClick={() => navigate('/auth')}
                style={{ marginTop: '3rem', padding: '0.75rem 1.5rem', cursor: 'pointer', borderRadius: '4px', border: '1px solid #ccc', backgroundColor: 'transparent' }}
            >
                Volver al Inicio
            </button>
        </div>
    );
}