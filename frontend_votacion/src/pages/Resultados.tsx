import { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from 'recharts';

const CANDIDATOS_INFO = {
    '1': { nombre: 'Keiko Fujimori', color: '#3b82f6' }, // blue-500
    '2': { nombre: 'Roberto Sanchez', color: '#10b981' }, // emerald-500
    '0': { nombre: 'Voto en Blanco', color: '#94a3b8' } // slate-400
};

export default function Resultados() {
    const location = useLocation();
    const navigate = useNavigate();
    
    const mensajeExito = location.state?.mensajeExito;
    const mensajeError = location.state?.mensajeError;

    const [tiempoRestante, setTiempoRestante] = useState<number | null>(null);
    const [escrutinio, setEscrutinio] = useState<Record<string, number> | null>(null);
    const [cargandoResultados, setCargandoResultados] = useState(false);
    const [errorEscrutinio, setErrorEscrutinio] = useState('');

    useEffect(() => {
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

        fetchTiempo();

        const intervalId = setInterval(() => {
            setTiempoRestante(prev => (prev !== null && prev > 0 ? prev - 1 : prev));
        }, 1000);

        return () => clearInterval(intervalId);
    }, [cargandoResultados, escrutinio]);

    useEffect(() => {
        if (tiempoRestante === 0 && !cargandoResultados && !escrutinio) {
            realizarEscrutinio();
        }
    }, [tiempoRestante, cargandoResultados, escrutinio]);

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

    const formatTime = (segundosTotales: number) => {
        const m = Math.floor(segundosTotales / 60);
        const s = segundosTotales % 60;
        return `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
    };

    // Preparamos los datos para Recharts, garantizando que todos los candidatos aparezcan
    const chartData = Object.keys(CANDIDATOS_INFO).map(id => ({
        name: CANDIDATOS_INFO[id as keyof typeof CANDIDATOS_INFO].nombre,
        votos: escrutinio ? (escrutinio[id] || 0) : 0,
        color: CANDIDATOS_INFO[id as keyof typeof CANDIDATOS_INFO].color
    }));

    return (
        <div className="min-h-screen bg-slate-50 py-12 px-4 sm:px-6 lg:px-8">
            <div className="max-w-4xl mx-auto space-y-8">
                
                {mensajeExito && (
                    <div className="bg-emerald-50 border-l-4 border-emerald-500 p-4 rounded-r-lg shadow-sm">
                        <div className="flex">
                            <div className="flex-shrink-0">
                                <span className="text-emerald-500 text-lg">✅</span>
                            </div>
                            <div className="ml-3">
                                <p className="text-sm font-medium text-emerald-800">{mensajeExito}</p>
                            </div>
                        </div>
                    </div>
                )}
                
                {mensajeError && (
                    <div className="bg-red-50 border-l-4 border-red-500 p-4 rounded-r-lg shadow-sm">
                        <div className="flex">
                            <div className="flex-shrink-0">
                                <span className="text-red-500 text-lg">🚨</span>
                            </div>
                            <div className="ml-3">
                                <p className="text-sm font-medium text-red-800">{mensajeError}</p>
                            </div>
                        </div>
                    </div>
                )}

                <div className="bg-white shadow-xl shadow-slate-200/50 rounded-3xl p-8 border border-slate-100 text-center">
                    <h2 className="text-3xl font-extrabold text-slate-900 mb-2">Centro de Escrutinio</h2>
                    
                    {tiempoRestante === null ? (
                        <div className="my-12">
                            <div className="animate-pulse flex flex-col items-center justify-center space-y-4">
                                <div className="h-12 w-12 bg-slate-200 rounded-full"></div>
                                <div className="h-4 bg-slate-200 rounded w-1/3"></div>
                            </div>
                        </div>
                    ) : tiempoRestante > 0 ? (
                        <div className="my-16 space-y-8">
                            <p className="text-lg text-slate-500 font-medium">
                                Las urnas aún están abiertas. El recuento de votos cifrados comenzará en:
                            </p>
                            <div className="text-8xl font-black text-transparent bg-clip-text bg-gradient-to-r from-blue-600 to-indigo-600 tracking-tighter tabular-nums leading-none">
                                {formatTime(tiempoRestante)}
                            </div>
                        </div>
                    ) : (
                        <div className="mt-8">
                            {cargandoResultados ? (
                                <div className="my-16 flex flex-col items-center justify-center space-y-6">
                                    <svg className="animate-spin h-12 w-12 text-blue-600" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                    </svg>
                                    <p className="text-lg text-slate-600 font-medium">Desencriptando la urna digital con la llave privada del servidor...</p>
                                </div>
                            ) : escrutinio ? (
                                <div className="animate-fade-in-up">
                                    <div className="inline-block bg-emerald-100 text-emerald-800 px-4 py-1 rounded-full text-sm font-bold tracking-wide uppercase mb-8">
                                        Resultados Oficiales
                                    </div>
                                    
                                    <div className="h-96 w-full mt-4 bg-slate-50 rounded-2xl p-4 border border-slate-100">
                                        <ResponsiveContainer width="100%" height="100%">
                                            <BarChart data={chartData} margin={{ top: 20, right: 30, left: 0, bottom: 5 }}>
                                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                                                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 14, fontWeight: 500 }} />
                                                <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontWeight: 500 }} />
                                                <Tooltip 
                                                    cursor={{ fill: '#f1f5f9' }}
                                                    contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1)' }}
                                                    itemStyle={{ fontWeight: 'bold' }}
                                                />
                                                <Bar dataKey="votos" radius={[8, 8, 0, 0]} maxBarSize={100}>
                                                    {chartData.map((entry, index) => (
                                                        <Cell key={`cell-${index}`} fill={entry.color} />
                                                    ))}
                                                </Bar>
                                            </BarChart>
                                        </ResponsiveContainer>
                                    </div>
                                    
                                    <div className="mt-8 grid grid-cols-3 gap-4">
                                        {chartData.map((entry, idx) => (
                                            <div key={idx} className="bg-slate-50 rounded-xl p-4 border border-slate-100 flex flex-col items-center">
                                                <span className="text-sm font-medium text-slate-500 mb-1">{entry.name}</span>
                                                <span className="text-2xl font-bold text-slate-800">{entry.votos}</span>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            ) : (
                                <p className="text-red-500 font-medium py-8">{errorEscrutinio}</p>
                            )}
                        </div>
                    )}

                    <div className="mt-12 pt-8 border-t border-slate-100">
                        <button 
                            onClick={() => navigate('/auth')}
                            className="text-slate-500 hover:text-slate-800 font-semibold px-6 py-2 rounded-lg hover:bg-slate-100 transition-colors"
                        >
                            ← Volver al Inicio
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}