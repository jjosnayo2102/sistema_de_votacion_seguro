interface TarjetaProps {
    id: string;
    nombre: string;
    partido: string;
    imagen?: string;
    seleccionado: boolean;
    onSelect: (id: string) => void;
}

export default function TarjetaCandidato({ id, nombre, partido, imagen, seleccionado, onSelect }: TarjetaProps) {
    return (
        <div 
            onClick={() => onSelect(id)}
            className={`
                p-6 rounded-2xl cursor-pointer text-center transition-all duration-300 ease-in-out transform hover:-translate-y-2 hover:shadow-xl
                ${seleccionado 
                    ? 'border-4 border-blue-500 bg-blue-50 shadow-lg scale-105' 
                    : 'border-2 border-slate-200 bg-white hover:border-blue-300 shadow-sm'
                }
            `}
        >
            <div className={`w-24 h-24 mx-auto rounded-full mb-5 overflow-hidden flex items-center justify-center text-4xl transition-colors duration-300 shadow-inner ${seleccionado ? 'bg-blue-200 text-blue-700' : 'bg-slate-100 text-slate-400'}`}>
                {imagen ? (
                    <img src={imagen} alt={nombre} className="w-full h-full object-cover" />
                ) : (
                    id === '0' ? '⚪' : '👤'
                )}
            </div>
            <h3 className="text-xl font-bold text-slate-800 mb-1">{nombre}</h3>
            <p className="text-sm font-semibold text-slate-500 tracking-wide uppercase">{partido}</p>
        </div>
    );
}