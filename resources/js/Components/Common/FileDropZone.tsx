import React, { useRef, useState } from 'react';
import { Box, Typography, CircularProgress } from '@mui/material';
import CloudUploadIcon from '@mui/icons-material/CloudUpload';

interface FileDropZoneProps {
    accept: string;
    label: string;
    hint?: string;
    multiple?: boolean;
    disabled?: boolean;
    loading?: boolean;
    onFilesSelected: (files: File[]) => void;
}

/**
 * Zona reutilizable de selección y arrastre de archivos para Studio.
 */
export const FileDropZone: React.FC<FileDropZoneProps> = ({
    accept,
    label,
    hint,
    multiple = false,
    disabled = false,
    loading = false,
    onFilesSelected,
}) => {
    const inputRef = useRef<HTMLInputElement | null>(null);
    const [isDragging, setIsDragging] = useState(false);

    const handleFiles = (fileList: FileList | null) => {
        if (!fileList || fileList.length === 0 || disabled || loading) return;
        onFilesSelected(Array.from(fileList));
    };

    return (
        <Box
            onClick={() => !disabled && !loading && inputRef.current?.click()}
            onDragOver={(e) => {
                e.preventDefault();
                if (!disabled && !loading) setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                handleFiles(e.dataTransfer.files);
            }}
            sx={{
                p: 2,
                border: '1px dashed',
                borderColor: isDragging ? 'primary.main' : 'rgba(255,255,255,0.2)',
                borderRadius: 2,
                bgcolor: isDragging ? 'rgba(2, 136, 209, 0.08)' : 'rgba(255,255,255,0.02)',
                textAlign: 'center',
                cursor: disabled || loading ? 'not-allowed' : 'pointer',
                opacity: disabled ? 0.5 : 1,
                transition: 'border-color 0.2s, background-color 0.2s',
                '&:hover': disabled || loading ? {} : {
                    borderColor: 'primary.light',
                    bgcolor: 'rgba(2, 136, 209, 0.05)',
                },
            }}
        >
            <input
                ref={inputRef}
                type="file"
                accept={accept}
                multiple={multiple}
                style={{ display: 'none' }}
                onChange={(e) => {
                    handleFiles(e.target.files);
                    e.target.value = '';
                }}
            />
            {loading ? (
                <CircularProgress size={24} sx={{ my: 0.5 }} />
            ) : (
                <CloudUploadIcon sx={{ fontSize: 28, color: 'primary.light', mb: 0.5 }} />
            )}
            <Typography variant="body2" fontWeight={600} color="text.primary">
                {loading ? 'Procesando archivo...' : label}
            </Typography>
            {hint && (
                <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 0.3 }}>
                    {hint}
                </Typography>
            )}
        </Box>
    );
};
