import React from 'react';
import { useParams } from 'react-router-dom';
import Homepage from './Homepage';

// A class's own page is the home page with that class open, so links can be shared.
function PublicPlaylist() {
  const { id } = useParams();
  return <Homepage classId={id} />;
}

export default PublicPlaylist;
