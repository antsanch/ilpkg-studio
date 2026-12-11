import React, { useState } from 'react';
import {
    Dialog,
    DialogTitle,
    DialogContent,
    DialogActions,
    TextField,
    Button,
    Stack,
    MenuItem,
} from '@mui/material';
import NoteAddIcon from '@mui/icons-material/NoteAdd';
import { NewProjectOptions } from '../../Stores/useStudioStore';

interface NewProjectDialogProps {
    open: boolean;
    onClose: () => void;
    onCreate: (options: NewProjectOptions) => void;
}

const DISCIPLINES = [
    'Anatomía Humana',
    'Neuroanatomía',
    'Histología',
    'Fisiología',
    'Cirugía',
    'Imagenología',
];

function slugify(text: string): string {
    return text
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'nueva-leccion';
}

/**
 * Diálogo para inicializar un nuevo proyecto ILPKG con metadatos clínicos.
 */
export const NewProjectDialog: React.FC<NewProjectDialogProps> = ({
    open,
    onClose,
    onCreate,
}) => {
    const [title, setTitle] = useState('Nueva Lección Anatómica');
    const [slug, setSlug] = useState('nueva-leccion-anatomica');
    const [slugEdited, setSlugEdited] = useState(false);
    const [discipline, setDiscipline] = useState('Anatomía Humana');
    const [authorName, setAuthorName] = useState('Dr. Autor Clínico');
    const [description, setDescription] = useState('');
    const [durationSeconds, setDurationSeconds] = useState(60);

    const handleTitleChange = (val: string) => {
        setTitle(val);
        if (!slugEdited) {
            setSlug(slugify(val));
        }
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!title.trim()) return;
        onCreate({
            title: title.trim(),
            slug: slug.trim() || slugify(title),
            discipline,
            authorName: authorName.trim() || 'Autor Clínico',
            description: description.trim(),
            durationSeconds: Math.max(10, Number(durationSeconds) || 60),
        });
        onClose();
    };

    return (
        <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
            <form onSubmit={handleSubmit}>
                <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <NoteAddIcon color="primary" />
                    Crear Nuevo Proyecto ILPKG
                </DialogTitle>
                <DialogContent dividers>
                    <Stack spacing={2} sx={{ mt: 0.5 }}>
                        <TextField
                            label="Título de la Lección"
                            value={title}
                            onChange={(e) => handleTitleChange(e.target.value)}
                            required
                            fullWidth
                            size="small"
                        />
                        <TextField
                            label="Slug (Identificador URL)"
                            value={slug}
                            onChange={(e) => {
                                setSlugEdited(true);
                                setSlug(slugify(e.target.value));
                            }}
                            required
                            fullWidth
                            size="small"
                        />
                        <Stack direction="row" spacing={2}>
                            <TextField
                                select
                                label="Disciplina"
                                value={discipline}
                                onChange={(e) => setDiscipline(e.target.value)}
                                fullWidth
                                size="small"
                            >
                                {DISCIPLINES.map((d) => (
                                    <MenuItem key={d} value={d}>
                                        {d}
                                    </MenuItem>
                                ))}
                            </TextField>
                            <TextField
                                label="Duración Inicial (seg)"
                                type="number"
                                value={durationSeconds}
                                onChange={(e) => setDurationSeconds(Number(e.target.value))}
                                inputProps={{ min: 10, max: 3600 }}
                                sx={{ width: 200 }}
                                size="small"
                            />
                        </Stack>
                        <TextField
                            label="Autor Principal"
                            value={authorName}
                            onChange={(e) => setAuthorName(e.target.value)}
                            fullWidth
                            size="small"
                        />
                        <TextField
                            label="Descripción Pedagógica"
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            multiline
                            rows={2}
                            fullWidth
                            size="small"
                        />
                    </Stack>
                </DialogContent>
                <DialogActions sx={{ px: 3, py: 1.5 }}>
                    <Button onClick={onClose} color="inherit">
                        Cancelar
                    </Button>
                    <Button type="submit" variant="contained" color="primary">
                        Crear Proyecto
                    </Button>
                </DialogActions>
            </form>
        </Dialog>
    );
};
