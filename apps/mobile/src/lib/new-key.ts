/** A UUID that tells two things apart. It is no secret, so ordinary random numbers are enough. */
export const newKey = () =>
  'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replaceAll('x', () =>
    Math.floor(Math.random() * 16).toString(16),
  );
