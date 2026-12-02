import ArrowDropDownIcon from '@mui/icons-material/ArrowDropDown';
import { Alert, AlertTitle, SelectChangeEvent } from '@mui/material';
import Accordion from '@mui/material/Accordion';
import AccordionDetails from '@mui/material/AccordionDetails';
import AccordionSummary from '@mui/material/AccordionSummary';
import Checkbox from '@mui/material/Checkbox';
import CircularProgress from '@mui/material/CircularProgress';
import FormControlLabel from '@mui/material/FormControlLabel';
import FormGroup from '@mui/material/FormGroup';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import { MuiChipsInput } from 'mui-chips-input';
import React, { useMemo, useRef } from 'react';

import { Parameter } from '../../lib/openSCAD/parseParameter';
import parseOpenScadParameters from '../../lib/openSCAD/parseParameter';
import { blankChecker, scadBlanks } from '../../lib/openSCAD/blanks';
import { useWorkspaceProvider } from '../providers/WorkspaceProvider';
import { useFileSystemProvider } from '../providers/FileSystemProvider';
import FileSelector from './FileSystem/FileSelector';
import { useOpenSCADProvider } from '../providers/OpenscadWorkerProvider';
import useDynamicImports from '../../hooks/useDynamicImports';

type Parameters = Parameter[];

type Props = {
  parameters: Parameters;
  onChange: (parameters: Parameters) => void;
};

// File import mapping - maps filenames to their required STL dependencies
const fileImportMap = {
  'bases-wall-primary.scad': scadBlanks.map((f) => ({ name: `stl: base: ${f}`, url: `/scad/${f}` })),
};

const validateNumber = (value) => {
  if (isNaN(Number(value))) {
    return { isError: true, textError: 'Input must be a number' };
  }
  return true;
};

const validateBoolean = (value) => {
  if (value !== 'true' && value !== 'false') {
    return {
      isError: true,
      textError: `Input must be a boolean (i.e. 'true' or 'false')`,
    };
  }
  return true;
};

export default function Customizer({ parameters, onChange }: Props) {
  const { code, setCode, selectedFile, setSelectedFile } = useWorkspaceProvider();
  const { files } = useFileSystemProvider();
  const { preview } = useOpenSCADProvider();
  const { importFiles, isLoading: isImporting, currentFile } = useDynamicImports();

  const changeParameter = (name: string, newValue?) => {
    const newParameters = parameters.map((parameter) => {
      if (parameter.name === name) {
        if (parameter.type === 'number') {
          newValue = Number(newValue);
        } else if (parameter.type === 'boolean') {
          newValue = Boolean(newValue);
        } else if (parameter.type === 'number[]') {
          newValue = newValue.map(Number);
        } else if (parameter.type === 'boolean[]') {
          newValue = newValue.map((v) => v === 'true');
        }

        return {
          ...parameter,
          value: newValue,
        };
      }
      return parameter;
    });
    onChange(newParameters);
  };

  const handleParameterChange = (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    changeParameter(event.target.name, event.target.value);
  };

  const handleCheckboxChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    changeParameter(event.target.name, event.target.checked);
  };

  const handleAutocompleteChange = (name) => (newValue?) => {
    changeParameter(name, newValue);
  };

  const lastSelect = useRef(0);

  // Load the selected file.
  const handleFileSelect = (event: SelectChangeEvent<string>) => {
    const file = files.find((f) => f.path === event.target.value);

    if (file) {
      const token = ++lastSelect.current;
      (async () => {
        // Check if this file has dependencies to load first
        const fileName = file.name;
        const dependencies = fileImportMap[fileName];
        
        if (dependencies) {
          console.log(`Loading dependencies for ${fileName}`);
          await importFiles(dependencies);
        }

        const text = await file.text();
        // A newer pick finished first while this one was still importing; don't overwrite it.
        if (token !== lastSelect.current) return;
        setCode(text);
        setSelectedFile(file.path);
        // parse parameters from new file and render
        const newParams = parseOpenScadParameters(text);
        preview(text, newParams);
      })();
    }
  };
  
  const hasBlank = useMemo(() => blankChecker(code, scadBlanks), [code]);
  const valueOf = (name: string) => parameters.find((p) => p.name === name)?.value as string;
  const noBlank = (name: string, value) =>
    !!hasBlank &&
    ((name === 'TEXTURE' && !hasBlank(value, valueOf('SIZE'))) ||
      (name === 'SIZE' && !hasBlank(valueOf('TEXTURE'), value)));

  // Group parameters
  const groups = useMemo(
    () =>
      parameters.reduce((acc, parameter) => {
        if (parameter.group) {
          if (!acc[parameter.group]) {
            acc[parameter.group] = [];
          }
          acc[parameter.group].push(parameter);
        } else {
          acc[''] = acc[''] || [];
          acc[''].push(parameter);
        }
        return acc;
      }, {}) as { [key: string]: Parameters },
    [parameters]
  );

  return (
    <div style={{ height: '100%', overflow: 'scroll', position: 'relative' }}>
      {isImporting && (
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(255, 255, 255, 0.9)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
          }}
        >
          <CircularProgress size={40} />
          <div style={{ marginTop: 16, textAlign: 'center' }}>
            <div>Loading STL dependencies...</div>
            {currentFile && (
              <div style={{ fontSize: '0.9em', color: '#666', marginTop: 8 }}>
                {currentFile}
              </div>
            )}
          </div>
        </div>
      )}
      
      <Alert severity="info" sx={{ mb: 1 }}>
        <AlertTitle>Customizer</AlertTitle>
      </Alert>
      <FileSelector onChange={handleFileSelect} selectedFile={selectedFile} namePrefixes={["bases-", "risers_"]} />
      {Object.entries(groups)
        .filter((x) => x[0].toLowerCase() !== 'hidden')
        .map(([groupName, groupParams], idx) => (
          <Accordion defaultExpanded={idx === 0} key={idx}>
            <AccordionSummary expandIcon={<ArrowDropDownIcon />}>
              {groupName || <i>Common Parameters</i>}
            </AccordionSummary>
            <AccordionDetails>
              {groupParams.map((parameter) => {
                if (
                  parameter.type === 'number' ||
                  parameter.type === 'string'
                ) {
                  if (parameter.options) {
                    return (
                      <TextField
                        select
                        label={parameter.description || parameter.name}
                        fullWidth
                        key={parameter.name}
                        name={parameter.name}
                        onChange={handleParameterChange}
                        value={parameter.value}
                        sx={{ mt: 2, p: 1 }}
                      >
                        {parameter.options.map((option, idx) => {
                          const disabled = noBlank(parameter.name, option.value);
                          return (
                            <MenuItem key={idx} value={option.value} disabled={disabled}>
                              {option.label || option.value}
                              {disabled && (parameter.name === 'SIZE' ? ' (not made for this texture)' : ' (not made in this size)')}
                            </MenuItem>
                          );
                        })}
                      </TextField>
                    );
                  }

                  return (
                    <TextField
                      label={parameter.description || parameter.name}
                      fullWidth
                      type={parameter.type}
                      key={parameter.name}
                      name={parameter.name}
                      onChange={handleParameterChange}
                      value={parameter.value}
                      InputProps={{
                        inputProps: {
                          maxLength: parameter.range?.max,
                          min: parameter.range?.min,
                          max: parameter.range?.max,
                          step: parameter.range?.step,
                        },
                      }}
                      sx={{ mt: 2, p: 1 }}
                    />
                  );
                } else if (parameter.type === 'boolean') {
                  return (
                    <FormGroup key={parameter.name}>
                      <FormControlLabel
                        control={
                          <Checkbox
                            name={parameter.name}
                            onChange={handleCheckboxChange}
                            checked={parameter.value === true}
                          />
                        }
                        label={parameter.description || parameter.name}
                      />
                    </FormGroup>
                  );
                } else if (
                  parameter.type === 'number[]' ||
                  parameter.type === 'string[]' ||
                  parameter.type === 'boolean[]'
                ) {
                  const type = parameter.type.replace('[]', '');
                  let validate;

                  if (type === 'number') {
                    validate = validateNumber;
                  } else if (type === 'boolean') {
                    validate = validateBoolean;
                  }

                  return (
                    <MuiChipsInput
                      key={parameter.name}
                      fullWidth
                      label={parameter.description || parameter.name}
                      onChange={handleAutocompleteChange(parameter.name)}
                      renderChip={(Component, key, chipProps) => {
                        // Rendering the label with a boolean would lead to errors,
                        // hence the toString() call.
                        return (
                          <Component
                            key={key}
                            {...chipProps}
                            title={chipProps.title.toString()}
                            label={chipProps.label.toString()}
                          />
                        );
                      }}
                      sx={{
                        mt: 2,
                        p: 1,
                      }}
                      validate={validate}
                      value={(
                        parameter.value as string[] | number[] | boolean[]
                      ).map((x) => x.toString())}
                    />
                  );
                }

                return (
                  <div key={parameter.name}>
                    {parameter.name} {parameter.type}
                  </div>
                );
              })}
            </AccordionDetails>
          </Accordion>
        ))}
    </div>
  );
}
