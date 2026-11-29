/* eslint-disable react/jsx-key -- pre-existing demo component preserved as-is. */
import { useEffect, useState, useRef } from 'react';

const Dropdown = ({ value, options, placeholder = 'Select', onChange }: any) => {
  const node: any = useRef<any>(null);

  const [open, setOpen]: any = useState(false);

  const handleClick = (e: any) => {
    if (node.current.contains(e.target)) {
      // inside click
      return;
    }
    // outside click
    setOpen(false);
  };

  const handleChange = (selectedValue: any) => {
    onChange(selectedValue);
    setOpen(false);
  };

  useEffect(() => {
    document.addEventListener('mousedown', handleClick);

    return () => {
      document.removeEventListener('mousedown', handleClick);
    };
  }, [open]);

  return (
    <div ref={node} className="dropdown">
      <button className="dropdown-toggler" onClick={(e: any) => setOpen(!open)}>
        {value || placeholder}
      </button>
      {open && (
        <ul className="dropdown-menu">
          {options.map((opt: any) => (
            <li className="dropdown-menu-item" onClick={(e: any) => handleChange(opt)}>
              {opt}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default Dropdown;
