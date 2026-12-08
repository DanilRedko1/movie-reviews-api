import request from 'supertest';
import { createApp } from '../../src/app';
import { Movie } from '../../src/models/movie.model';
import { movieDtoSchema, moviePageSchema } from '../../src/schemas/movie.schema';
import { clearTestDb, connectTestDb, disconnectTestDb } from '../helpers/db';
import { authHeaderFor, createMovie, createUser } from '../helpers/factories';

const app = createApp();

beforeAll(connectTestDb);
beforeEach(clearTestDb);
afterAll(disconnectTestDb);

const UNKNOWN_ID = '64b0c0ffee0000000000aaaa';
const valid = {
  title: 'Alien',
  releaseYear: 1979,
  genres: ['Horror', 'Sci-Fi'],
  director: 'Ridley Scott',
  actors: ['Sigourney Weaver'],
  description: 'In space no one can hear you scream',
};

const snapshot = async () => JSON.stringify(await Movie.find().sort({ _id: 1 }).lean());

function expectError(res: request.Response, status: number, code: string): void {
  expect(res.status).toBe(status);
  expect(res.body.error.code).toBe(code);
}

describe('POST /movies', () => {
  it('creates a movie for the caller and answers with the strict Movie DTO', async () => {
    const { user } = await createUser();
    const res = await request(app).post('/movies').set('Authorization', authHeaderFor(user)).send(valid);

    expect(res.status).toBe(201);
    const dto = movieDtoSchema.parse(res.body);
    expect(dto).toMatchObject({
      title: 'Alien',
      genres: ['horror', 'sci-fi'],
      createdBy: user.id,
      reviewCount: 0,
      averageRating: null,
    });
    expect(await Movie.countDocuments()).toBe(1);
  });

  it('lets an admin create a movie', async () => {
    const { user: admin } = await createUser({ role: 'admin' });
    const res = await request(app).post('/movies').set('Authorization', authHeaderFor(admin)).send(valid);
    expect(res.status).toBe(201);
    expect(res.body.createdBy).toBe(admin.id);
  });

  it('applies defaults for actors and description', async () => {
    const { user } = await createUser();
    const { title, releaseYear, genres, director } = valid;
    const res = await request(app)
      .post('/movies')
      .set('Authorization', authHeaderFor(user))
      .send({ title, releaseYear, genres, director });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ actors: [], description: '' });
  });

  it('rejects an anonymous caller with 401', async () => {
    const res = await request(app).post('/movies').send(valid);
    expectError(res, 401, 'UNAUTHENTICATED');
    expect(await Movie.countDocuments()).toBe(0);
  });

  it('rejects an invalid body with 400 and details', async () => {
    const { user } = await createUser();
    const res = await request(app)
      .post('/movies')
      .set('Authorization', authHeaderFor(user))
      .send({ ...valid, title: '', releaseYear: 1700 });

    expectError(res, 400, 'VALIDATION_ERROR');
    expect(res.body.error.details.map((d: { path: string }) => d.path).sort()).toEqual(['releaseYear', 'title']);
    expect(await Movie.countDocuments()).toBe(0);
  });

  it('rejects createdBy in the body with 400 and stores nothing', async () => {
    const { user } = await createUser();
    const { user: other } = await createUser();
    const res = await request(app)
      .post('/movies')
      .set('Authorization', authHeaderFor(user))
      .send({ ...valid, createdBy: other.id });

    expectError(res, 400, 'VALIDATION_ERROR');
    expect(await Movie.countDocuments()).toBe(0);
  });

  it('rejects a duplicate title and year with 409, ignoring case', async () => {
    const { user } = await createUser();
    const auth = authHeaderFor(user);
    await request(app).post('/movies').set('Authorization', auth).send(valid).expect(201);

    const res = await request(app)
      .post('/movies')
      .set('Authorization', auth)
      .send({ ...valid, title: 'ALIEN' });

    expectError(res, 409, 'CONFLICT');
    expect(res.body.error.message).toBe('A movie with this title and year already exists');
    expect(await Movie.countDocuments()).toBe(1);
  });

  it('two parallel creates of the same movie give one 201, one 409 and one stored movie', async () => {
    const { user } = await createUser();
    const send = () => request(app).post('/movies').set('Authorization', authHeaderFor(user)).send(valid);

    const results = await Promise.all([send(), send()]);

    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await Movie.countDocuments()).toBe(1);
  });
});

describe('GET /movies/:id', () => {
  it('returns the movie without a token', async () => {
    const movie = await createMovie({ title: 'Heat' });
    const res = await request(app).get(`/movies/${movie.id}`);

    expect(res.status).toBe(200);
    expect(movieDtoSchema.parse(res.body)).toMatchObject({ id: movie.id, title: 'Heat', reviewCount: 0, averageRating: null });
  });

  it('accepts an upper-case id and answers with the lower-case id', async () => {
    const movie = await createMovie({ title: 'Heat' });
    const res = await request(app).get(`/movies/${movie.id.toUpperCase()}`);
    expect(res.status).toBe(200);
    expect(res.body.id).toBe(movie.id);
  });

  it('answers 404 for an unknown id', async () => {
    expectError(await request(app).get(`/movies/${UNKNOWN_ID}`), 404, 'NOT_FOUND');
  });

  it('answers 400 for a malformed id', async () => {
    expectError(await request(app).get('/movies/not-an-id'), 400, 'VALIDATION_ERROR');
  });

  it('answers 400, not 500, for broken percent-encoding', async () => {
    expectError(await request(app).get('/movies/%E0%A4%A'), 400, 'VALIDATION_ERROR');
  });
});

describe('GET /movies', () => {
  it('works without a token and returns pagination metadata', async () => {
    const { user } = await createUser();
    for (let i = 0; i < 3; i += 1) await createMovie({ createdBy: user });

    const res = await request(app).get('/movies?limit=2&page=2');

    expect(res.status).toBe(200);
    const page = moviePageSchema.parse(res.body);
    expect(page).toMatchObject({ page: 2, limit: 2, total: 3 });
    expect(page.items).toHaveLength(1);
  });

  it('uses page 1, limit 20 and an empty result by default', async () => {
    const res = await request(app).get('/movies');
    expect(res.body).toEqual({ items: [], page: 1, limit: 20, total: 0 });
  });

  describe('filters', () => {
    beforeEach(async () => {
      const { user } = await createUser();
      await createMovie({
        createdBy: user,
        title: 'Alien',
        releaseYear: 1979,
        genres: ['horror', 'sci-fi'],
        director: 'Ridley Scott',
        actors: ['Sigourney Weaver'],
      });
      await createMovie({
        createdBy: user,
        title: 'Aliens',
        releaseYear: 1986,
        genres: ['action', 'sci-fi'],
        director: 'James Cameron',
        actors: ['Michael Biehn'],
      });
      await createMovie({ createdBy: user, title: 'Heat', releaseYear: 1995, genres: ['crime'], director: 'Michael Mann' });
    });

    const titles = async (qs: string) => {
      const res = await request(app).get(`/movies?sort=title&order=asc&${qs}`);
      expect(res.status).toBe(200);
      return res.body.items.map((m: { title: string }) => m.title);
    };

    it('q', async () => expect(await titles('q=ALIEN')).toEqual(['Alien', 'Aliens']));
    it('genre', async () => expect(await titles('genre=Crime')).toEqual(['Heat']));
    it('year', async () => expect(await titles('year=1986')).toEqual(['Aliens']));
    it('director', async () => expect(await titles('director=mann')).toEqual(['Heat']));
    it('actor', async () => expect(await titles('actor=weaver')).toEqual(['Alien']));
    it('two filters together', async () =>
      expect(await titles('genre=sci-fi&year=1979')).toEqual(['Alien']));
    it('sorts by title descending', async () => {
      const res = await request(app).get('/movies?sort=title&order=desc');
      expect(res.body.items.map((m: { title: string }) => m.title)).toEqual(['Heat', 'Aliens', 'Alien']);
    });
    it('total counts all matches, not the page', async () => {
      const res = await request(app).get('/movies?genre=sci-fi&limit=1');
      expect(res.body).toMatchObject({ total: 2, limit: 1 });
      expect(res.body.items).toHaveLength(1);
    });
  });

  it.each([
    ['limit above 100', 'limit=101'],
    ['limit 0', 'limit=0'],
    ['page 0', 'page=0'],
    ['a sort outside the allowlist', 'sort=averageRating'],
    ['an unknown parameter', 'foo=bar'],
    ['an operator object', 'q[$ne]=x'],
    ['a repeated parameter', 'q=a&q=b'],
    ['a non-numeric year', 'year=abc'],
  ])('answers 400 for %s', async (_name, qs) => {
    expectError(await request(app).get(`/movies?${qs}`), 400, 'VALIDATION_ERROR');
  });

  it('accepts limit 100', async () => {
    expect((await request(app).get('/movies?limit=100')).status).toBe(200);
  });
});

describe.each([
  ['PATCH', (id: string) => request(app).patch(`/movies/${id}`).send({ title: 'Changed' })],
  ['DELETE', (id: string) => request(app).delete(`/movies/${id}`)],
] as const)('%s /movies/:id authorization', (method, send) => {
  const expectedSuccess = method === 'PATCH' ? 200 : 204;

  async function movieWithOwner() {
    const { user: owner } = await createUser();
    const movie = await createMovie({ createdBy: owner });
    return { owner, movie };
  }

  it('lets the owner through', async () => {
    const { owner, movie } = await movieWithOwner();
    const res = await send(movie.id).set('Authorization', authHeaderFor(owner));

    expect(res.status).toBe(expectedSuccess);
    if (method === 'PATCH') expect(movieDtoSchema.parse(res.body).title).toBe('Changed');
    else expect(await Movie.countDocuments()).toBe(0);
  });

  it('lets an admin who is not the owner through', async () => {
    const { movie } = await movieWithOwner();
    const { user: admin } = await createUser({ role: 'admin' });
    const res = await send(movie.id).set('Authorization', authHeaderFor(admin));

    expect(res.status).toBe(expectedSuccess);
  });

  it('answers 401 to an anonymous caller and changes nothing', async () => {
    const { movie } = await movieWithOwner();
    const before = await snapshot();

    expectError(await send(movie.id), 401, 'UNAUTHENTICATED');
    expect(await snapshot()).toBe(before);
  });

  it('answers 403 to another signed-in user and changes nothing', async () => {
    const { movie } = await movieWithOwner();
    const { user: other } = await createUser();
    const before = await snapshot();

    expectError(await send(movie.id).set('Authorization', authHeaderFor(other)), 403, 'FORBIDDEN');
    expect(await snapshot()).toBe(before);
  });

  it('answers 404 for an unknown id', async () => {
    const { user } = await createUser();
    expectError(await send(UNKNOWN_ID).set('Authorization', authHeaderFor(user)), 404, 'NOT_FOUND');
  });

  it('answers 400 for a malformed id', async () => {
    const { user } = await createUser();
    expectError(await send('nope').set('Authorization', authHeaderFor(user)), 400, 'VALIDATION_ERROR');
  });
});

describe('PATCH /movies/:id', () => {
  it('changes only the sent fields and bumps nothing else', async () => {
    const { user } = await createUser();
    const movie = await createMovie({ createdBy: user, director: 'Original', genres: ['drama'] });

    const res = await request(app)
      .patch(`/movies/${movie.id}`)
      .set('Authorization', authHeaderFor(user))
      .send({ genres: ['Thriller', 'thriller'] });

    expect(res.status).toBe(200);
    expect(movieDtoSchema.parse(res.body)).toMatchObject({
      title: movie.title,
      director: 'Original',
      genres: ['thriller'],
      createdBy: user.id,
    });
  });

  it('answers 409 for a title and year another movie has, and changes nothing', async () => {
    const { user } = await createUser();
    await createMovie({ createdBy: user, title: 'Alien', releaseYear: 1979 });
    const other = await createMovie({ createdBy: user, title: 'Aliens', releaseYear: 1986 });
    const before = await snapshot();

    const res = await request(app)
      .patch(`/movies/${other.id}`)
      .set('Authorization', authHeaderFor(user))
      .send({ title: 'alien', releaseYear: 1979 });

    expectError(res, 409, 'CONFLICT');
    expect(await snapshot()).toBe(before);
  });

  it.each([
    ['an empty object', {}],
    ['createdBy', { createdBy: UNKNOWN_ID }],
    ['an invalid field', { title: '' }],
  ])('answers 400 for %s and changes nothing', async (_name, body) => {
    const { user } = await createUser();
    const movie = await createMovie({ createdBy: user });
    const before = await snapshot();

    const res = await request(app).patch(`/movies/${movie.id}`).set('Authorization', authHeaderFor(user)).send(body);

    expectError(res, 400, 'VALIDATION_ERROR');
    expect(await snapshot()).toBe(before);
  });
});

describe('DELETE /movies/:id', () => {
  it('removes only the requested movie', async () => {
    const { user } = await createUser();
    const gone = await createMovie({ createdBy: user });
    const kept = await createMovie({ createdBy: user });

    await request(app).delete(`/movies/${gone.id}`).set('Authorization', authHeaderFor(user)).expect(204);

    expect(await Movie.findById(gone.id)).toBeNull();
    expect(await Movie.findById(kept.id)).not.toBeNull();
    await request(app).get(`/movies/${gone.id}`).expect(404);
  });
});
