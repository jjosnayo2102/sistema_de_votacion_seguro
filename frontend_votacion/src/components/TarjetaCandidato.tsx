interface TarjetaProps {
    id: string;
    nombre: string;
    partido: string;
    seleccionado: boolean;
    onSelect: (id: string) => void;
}

export default function TarjetaCandidato({ id, nombre, partido, seleccionado, onSelect }: TarjetaProps) {
    return (
        <div 
            onClick={() => onSelect(id)}
            style={{
                border: seleccionado ? '3px solid #007bff' : '1px solid #ccc',
                borderRadius: '8px',
                padding: '1rem',
                cursor: 'pointer',
                textAlign: 'center',
                backgroundColor: seleccionado ? '#e6f2ff' : '#fff',
                transition: 'all 0.2s'
            }}
        >
            {/* Aquí podrías agregar una etiqueta <img> si tuvieras las fotos en tu carpeta assets */}
            <div style={{ width: '100px', height: '100px', backgroundColor: '#ddd', margin: '0 auto', borderRadius: '50%' }}></div>
            <h3 style={{ margin: '10px 0 5px 0' }}>{nombre}</h3>
            <p style={{ color: '#666', margin: 0 }}>{partido}</p>
        </div>
    );
}